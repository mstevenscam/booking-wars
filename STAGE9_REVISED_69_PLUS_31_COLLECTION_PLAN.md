# BOOKING WARS — STAGE 9 REVISED IMPORTED COLLECTION & OFFICIAL SET 1 PLAN (`69 + 31 = 100`)
## Decision Revision: Unconditional Retention of All 69 Imported Source Cards & Recalculated 31-Card Official Set 1

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Task Type:** Strictly Read-Only Planning Update (`Implementation Authorization: NONE`)  
**Date:** 2026-11-24  
**Authoritative Protocol:** [`MULTI_AGENT_ENGINEERING_PROTOCOL.md`](./MULTI_AGENT_ENGINEERING_PROTOCOL.md) & [`AGENTS.md`](./AGENTS.md)  
**Companion Inventory CSV (69 Retained Rows):** [`STAGE9_REVISED_69_RETAINED_IMPORTED_INVENTORY.csv`](./STAGE9_REVISED_69_RETAINED_IMPORTED_INVENTORY.csv)  
**Accepted Technical Evidence Baseline:** [`STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md`](./STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md) (`ACCEPT`) & [`STAGE9_OFFICIAL_SET_1_36_CARD_COMPATIBILITY_MATRIX.md`](./STAGE9_OFFICIAL_SET_1_36_CARD_COMPATIBILITY_MATRIX.md)  

---

## 0. EXECUTIVE REVISION SUMMARY & SUPERSESSION NOTICE

Per the Director's binding collection-design ruling on November 24, 2026:
1. **Unconditional Retention of All 69 Unique Imported Source Cards:** Scenario B is **superseded and withdrawn**. None of the five previously proposed exclusions may be removed, deleted, pruned out of active play, deactivated, or hidden:
   - `TIMS EQUIPTMENT copy`
   - `IMPOSTER MATT`
   - `ROB FRONT`
   - `Cebastian Roberts FRONT`
   - `DYLAN FRONT`
2. **Action 5 Removed:** The previously planned verification step `"Verify Scenario B"` (`64`-card pruning check) is permanently **removed** and replaced by **Verify 69-Card Retention Integrity**.
3. **Updated 100-Card Collection Arithmetic:**
   $$\mathbf{69\text{ Retained Unique Imported Source Cards} + 31\text{ Newly Designed Official Set 1 Cards} = 100\text{ Total Unique Playable Cards}}$$
4. **Legacy 22 Built-In Official Cards:** Remain excluded from the `100`-card count and remain slated for retirement/removal only when a future Official Set 1 implementation stage is explicitly authorized.
5. **All 12 Stage 7 `HOLD` Decisions (`Q1–Q8`, `E-23`, `E-25`, `E-27`, `E-28`):** Remain preserved completely untouched.
6. **Zero Runtime Changes Made Here:** No source code (`.ts`, `.tsx`, `.css`), engine rules, tests, `package.json`, `public/`, IndexedDB, `localStorage`, saved decks, or Git/GitHub state was altered in this planning update.

---

## 1. DELIVERABLE 1 — REVISED 69-CARD RETAINED IMPORTED INVENTORY

### 1.1 Archive-to-Runtime Reconciliation Accounting (`79` Archive Scans → `69` Retained Candidates)

As proven in [`STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md`](./STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md) and stored row-by-row in [`STAGE9_REVISED_69_RETAINED_IMPORTED_INVENTORY.csv`](./STAGE9_REVISED_69_RETAINED_IMPORTED_INVENTORY.csv) (`69` rows, `0` excluded):

| Inventory Bucket | Unique Source Scans | `playable_definitions` Count | Current Live Runtime State (`http://localhost:3000/`) | Revised Stage 9 Status (Zero Cards Excluded) |
| :--- | :---: | :---: | :--- | :--- |
| **Single-Var Confirmed Playable (Incl. `ROB FRONT`, `Cebastian Roberts FRONT`, `DYLAN FRONT`)** | **`55`** | `55` | Active in Collection, Deck Builder & AI Pool (`55`) | **`Retained — Confirmed Playable`** (`52` standard + **`3` Director Unconditional**) |
| **Multi-Var Active Groups (`VR MATT`, `Fishing Vicky`, `Spider mom`)** | **`3`** | `6` | All `6` defs active in Collection/Deck/AI (`+3` duplicate UI slots) | **`Retained — Confirmed Playable (Multi-Variation Policy Required)`** |
| **Multi-Var Mixed Group (`BRAIN`)** | **`1`** | `2` | Var 2 (`3` SH `UNCOMMON`) active (`1`); Var 1 (`6` SH `RARE`) blocked | **`Retained — Active Var 2 Playable / Var 1 Blocked RARE (Multi-Variation Policy Required)`** |
| **Single-Var Partially Verified Equipment (`TIMS EQUIPTMENT copy`)** | **`1`** | `1` | Active stat-only (`3` SH `UNCOMMON`), custom text `CAFFINE!!!!!` (`abilityId: null`) | **`Retained (Director Unconditional) — Partially Verified (CAFFINE!!!!! Decision Required)`** |
| **Single-Var Partially Verified Policy (`UNDEAD SPENCER`)** | **`1`** | `1` | Active in `Random 1`; `ON_DEPLOY` `Timmy Run` skipped on hand-play (`actions.ts:726`) | **`Retained — Conditional on Policy Trigger Parity Fix`** |
| **Single-Var Blocked `RARE` Characters (`DARIK CHAOS`, `DRE FRONT`, `DYLAN WRAY FRONT`, `RYANN WITCH`, `STERN CARRARA`, `SPIDER LEV`, `TAYA CHAOS`)** | **`7`** | `7` | Blocked by `normalizeRarity('RARE') → 'SUPERVISOR'` (`cardCompatibilityValidator.ts:442`) | **`Retained — Conditional on RARE Validator Fix`** |
| **Multi-Var Blocked `RARE` Character (`IMPOSTER MATT`)** | **`1`** | `2` | Both Vars (`3` SH `Snow Day`, `6` SH `Timbits`) blocked by `RARE` bug | **`Retained (Director Unconditional) — Conditional on RARE Validator Fix & Variation Policy`** |
| **SUBTOTAL: UNIQUE IMPORTED SOURCE CARDS** | **`69`** | **`74`** | **`61` unique (`64` UI entries) active; `8` unique blocked** | **ALL `69` UNCONDITIONALLY RETAINED (`0` Excluded)** |
| **Archived Only (`0` Playable Definitions — Back Scans, `original.png`, Unlinked Duplicate `TIMS_EQUIPTMENT.png`)** | `10` | `0` | Preserved in Archive (`79` total scans); not playable card identities | Preserved untouched in Archive (`79` total archive scans) |
| **GRAND TOTAL IN ARCHIVE DB** | **`79`** | **`74`** | — | **Zero scans deleted; `69` playable identities retained** |

### 1.2 Explicit Accounting of the Five Unconditionally Retained Cards

Every one of the five previously excluded cards is preserved and tracked to full readiness:

| Retained Card Title | Source Scan (`archive_records`) | Card Type / Rarity / Dept / Stats | Current Technical & Live Playability State | Saved Deck (`Random 1`) Presence | Required Work Before Full Acceptance (Without Any Exclusion) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`TIMS EQUIPTMENT copy`** | `TIMS_EQUIPTMENT copy.png` *(with unlinked `TIMS_EQUIPTMENT.png` + `TIMS_EQUIPTMENT_BACK.png` preserved in Archive)* | `EQUIPMENT` · `UNCOMMON` · `ADMIN` (`"Tech"`) · `3` SH · `+2/+2` *(UI/Archive stats; custom ability text `CAFFINE!!!!!`)* | **Partially Verified (Active):** Equips without crashing as stat-only Equipment because `abilityId: null` resolves `abilities: []`, but displays a broken empty `CAFFINE!!!!!:` ability header (`CreatePlayableCardModal.tsx:434-459`). | Not in `Random 1` (`0` breakage) | Director decision on `CAFFINE!!!!!` intent (Section 4), apply UI/ability mapping, and add in-match attach behavioral test. |
| **`IMPOSTER MATT`** | `IMPOSTER MATT.png` | `CHARACTER` · `RARE` (`2` vars: Var 1 `3` SH `FACILITIES` `3/4` `Snow Day`; Var 2 `6` SH `BOOKING`/`1/1` `2/6` `Timbits`) | **Blocked (Invalid / Incomplete):** Both `RARE` Work Study definitions fail `cardCompatibilityValidator.ts:274,442` (`normalizeRarity('RARE') → 'SUPERVISOR'`) → `card_importer.ts:372`. | Not in `Random 1` (`0` breakage) | (1) Fix `normalizeRarity('RARE')`; (2) Director ruling on Multi-Variation Policy & canonical `IMPOSTER MATT` variation (Section 2); (3) match verification. |
| **`ROB FRONT`** | `ROB FRONT.jpg` | `CHARACTER` · `COMMON` · `TECH` (`"Student"`) · `2` SH · `0/4` · `Staging Order 1` (`Front Desk Guard`) | **Confirmed Playable (Active):** Valid in Collection (`817e37bd`), Deck Builder, and `aiDeckBuilder` (`VALID_PLAYABLE`). Not yet observed deployed in Gate 7 / Nov 20 match logs. | Not in `Random 1` (`0` breakage) | Confirm presence in `69`-card Collection/Deck/AI checks; add automated deployment/Guard smoke coverage in Phase 9D regression suite. |
| **`Cebastian Roberts FRONT`** | `Cebastian Roberts FRONT.jpg` | `CHARACTER` · `COMMON` · `TECH` (`"Student"`) · `1` SH · `1/1` · Vanilla | **Confirmed Playable (Active):** Valid in Collection (`817e37bd`), Deck Builder, and `aiDeckBuilder` (`VALID_PLAYABLE`). | Not in `Random 1` (`0` breakage) | Confirm presence in `69`-card Collection/Deck/AI checks; add automated play/stat smoke coverage in Phase 9D regression suite. |
| **`DYLAN FRONT`** | `DYLAN FRONT.jpg` | `CHARACTER` · `COMMON` · `TECH` (`"Student"`) · `3` SH · `3/2` · Vanilla | **Confirmed Playable (Active):** Valid in Collection (`817e37bd`), Deck Builder, and `aiDeckBuilder` (`VALID_PLAYABLE`). | Not in `Random 1` (`0` breakage) | Confirm presence in `69`-card Collection/Deck/AI checks; add automated play/stat smoke coverage in Phase 9D regression suite. |

*(Full 69-row inventory matrix with all 22 structured columns is stored in [`STAGE9_REVISED_69_RETAINED_IMPORTED_INVENTORY.csv`](./STAGE9_REVISED_69_RETAINED_IMPORTED_INVENTORY.csv).)*

---

## 2. DELIVERABLE 2 — REVISED MULTI-VARIATION ANALYSIS (`5` GROUPS, ZERO SOURCE LOSS)

Every one of the `5` multi-variation scans (`10` `PlayableCardDefinition` records total across `79` `archive_records`) is retained. Below is the reconciled side-by-side comparison and identity impact analysis:

### 2.1 Side-by-Side Variation Inventory (`5` Scans, `10` Playable Definitions)

| Group | Source Scan & `archiveId` | Variation 1 | Variation 2 | Current Runtime Impact & Post-`RARE`-Fix Risk |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **`VR MATT`**<br>`VR MATT.png`<br>`arc-vr-matt-1b54d846ebe608e5` | `play-1795456290785-5s55u`<br>`SUPERVISOR` · `ADMIN` (`Tech`)<br>`9` SH · `5/4` · **`Boss Dirt`** | `play-1795460211769-7byjd`<br>`COMMON` (`WORK_STUDY`) · `TECH` (`Student`)<br>`10` SH · `6/6` · **`Boss Dirt`** | **Both Active:** Inflates Collection by `+1` and allows **`1× Sup + 2× Com = 3` copies of `VR MATT`** in one 30-card deck (human + AI). |
| **2** | **`Fishing Vicky`**<br>`Fishing Vicky.png`<br>`arc-fishing-vicky-89aa57b27cba2dc4` | `play-1795456325299-bxams`<br>`SUPERVISOR` · `ADMIN` (`Tech`)<br>`6` SH · `6/6` · **`Staging Order 1`** (`Front Desk Guard`) | `play-1795460248386-0s8k6`<br>`SUPERVISOR` · `ADMIN` (`Tech`)<br>`10` SH · `10/5` · **`Troubleshooting`** | **Both Active:** Inflates Collection by `+1`. 1-Supervisor deck rule blocks pairing in 1 deck, **but** gives `Fishing Vicky` **`2×` selection weight** in `aiDeckBuilder.ts:207`. |
| **3** | **`Spider mom`**<br>`Spider mom.png`<br>`arc-spider-mom-db5c5d92128069ab` | `play-1795456347873-6uoaa`<br>`SUPERVISOR` · `ADMIN` (`Tech`)<br>`7` SH · `2/6` · **`Gaffer Tape Patch`** | `play-1795460290939-43ldt`<br>`SUPERVISOR` · `TECH` (`Student`)<br>`5` SH · `4/5` · **`Graduating`** | **Both Active:** Inflates Collection by `+1`. 1-Supervisor rule blocks pairing in 1 deck, **but** gives `Spider mom` **`2×` selection weight** in `aiDeckBuilder.ts:207`. |
| **4** | **`BRAIN`**<br>`BRAIN_FRONT.png`<br>`arc-brain-front-7442ee57a037d547` | `play-excluded-1`<br>`RARE` (`WORK_STUDY`) · `FACILITIES`<br>`6` SH · `4/5` · **`Snow Day`** *(Blocked today)* | `play-unexposed-id-60`<br>`UNCOMMON` (`WORK_STUDY`) · `FACILITIES`<br>`3` SH · `3/4` · **`Snow Day`** *(Active today)* | **Post-`RARE`-fix Bypass:** Once `RARE` validates, both enter Collection/Deck/AI simultaneously, permitting **`2×` Var 1 + `2×` Var 2 = `4` copies of `BRAIN` (`Snow Day`)** in one deck! |
| **5** | **`IMPOSTER MATT`**<br>`IMPOSTER MATT.png`<br>`arc-imposter-matt-a0b8e53bbe28d52a` | `play-excluded-8`<br>`RARE` (`WORK_STUDY`) · `FACILITIES`<br>`3` SH · `3/4` · **`Snow Day`** *(Blocked today)* | `play-excluded-9`<br>`RARE` (`WORK_STUDY`) · `BOOKING`/`1/1`<br>`6` SH · `2/6` · **`Timbits`** *(Blocked today)* | **Post-`RARE`-fix Bypass & Design Conflict:** Both variations have different costs, departments, stats, and abilities; unlocking both creates **`4` copies of `IMPOSTER MATT`** in one deck unless resolved. Director choice required (neither may be unilaterally picked). |

### 2.2 Code Verification of Copy-Limit, Deck Legality & Saved-Deck Impact

- **Why Variations Inflate Counts & Bypass 2-Copy Caps:**
  - `cardBridge.ts:126-135, 251-252` deduplicates solely by `playableCardId` (`seenIds.has(playable.playableCardId)`), setting `card.id = card.templateId = playable.playableCardId`.
  - `DeckBuilderScreen.tsx:485-519`, `savedDeckService.ts:381-415`, `matchBridge.ts:184-249`, and `aiDeckBuilder.ts:364-378, 529-620` all enforce the 2-copy limit and 1-Supervisor cap per `cardId` (`playableCardId`), **not** per `archiveId` or `displayName`.
  - **Gap in `cardBridge.getImportedCards()`:** Unlike `matchBridge.ts:236` and `aiDeckBuilder.ts:381`, [`cardBridge.ts:134`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardBridge.ts#L134) does **not** currently check `playable.isActive !== false`. If `isActive: false` is used later to keep alternate variations archived non-destructively while keeping exactly 1 canonical active entry per source card, `cardBridge.ts:134` must honor `playable.isActive !== false`.
- **Saved-Deck Audit (`STAGE9_IMPORTED_VARIATION_GROUP_ANALYSIS.md`):**
  - Active deck **`Random 1` (`30/30 Valid Roster`)** uses **0** cards from any of the `5` multi-variation groups (`VR MATT`, `Fishing Vicky`, `Spider mom`, `BRAIN`, `IMPOSTER MATT`) and **0** of the 5 retained cards (`TIMS EQUIPTMENT copy`, `IMPOSTER MATT`, `ROB FRONT`, `Cebastian Roberts FRONT`, `DYLAN FRONT`). **Zero breakage to `Random 1` under any variation policy.**
  - Historical Nov 20 test decks (`Audit Fresh Deck *`, `Closure Lifecycle Deck *`) already hold `9–18` missing archive refs from prior Nov 20–23 re-saves and are safely preserved as JSON with missing-ref diagnostics (`savedDeckService.ts:381-415`).
- **Director Policy Options (All Preserve 100% of Source Scans & `playable_definitions` Records):**
  - **Option C (Recommended for Clean `69 + 31 = 100` Budget):** Retain **all 69** source cards and preserve every alternate variation record in `playable_definitions` (`archive_records` untouched), marking exactly **1 canonical active variation** per source scan (`isActive: true`, alternate `isActive: false` with `cardBridge.ts:134` filtering inactive entries). Result: Collection shows **exactly `69`** imported cards (`1` per source identity), `0` 3-copy/4-copy deck bypasses, `0` 2× AI Supervisor weight, and **zero** lost scan or definition records. *(Note: Director must explicitly pick Var 1 vs Var 2 for `IMPOSTER MATT`, and confirm recommended Var 1/Var 2 choices for `VR MATT`, `Fishing Vicky`, `Spider mom`, `BRAIN`.)*
  - **Option B (Dual-Variation Active + Grouped `archiveId` Deck Limit):** Allow players to choose either variation when building decks, while enforcing a shared `archiveId` `max 2` (and `max 1` Supervisor) rule across `DeckBuilderScreen`, `savedDeckService`, `matchBridge`, and `aiDeckBuilder`, and grouping by `archiveId` in UI collection counters.
  - **Option A (Leave All `10` Variations Independently Active):** Unblocked post-`RARE`-fix Collection count becomes **`74`** imported definitions (`+31 = 105` playable definitions, exceeding `100` cards) and allows `3`-copy `VR MATT`, `4`-copy `BRAIN`, `4`-copy `IMPOSTER MATT`, and `2×` AI Supervisor weighting.

---

## 3. DELIVERABLE 3 — REVISED `RARE` CHARACTER VALIDATION INVESTIGATION

### 3.1 Verified 3-File Defect Chain

Reproduced in-memory and confirmed in live `http://localhost:3000/` (`d5579239` `final_step_48.png`):
1. [`src/ui/archive/CreatePlayableCardModal.tsx:167-168, 193`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/CreatePlayableCardModal.tsx#L167-L168): Every non-`SUPERVISOR` `CHARACTER` saved in the modal (including `rarity: 'RARE'`) gets stamped `{ isWorkStudy: true, subtype: 'WORK_STUDY' }`.
2. [`src/ui/archive/cardCompatibilityValidator.ts:274, 439-448`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardCompatibilityValidator.ts#L439-L448): `validate()` calls `normalizeRarity(card.rarity)`:
   - Line `441`: `case 'SUPERVISOR': return 'SUPERVISOR';`
   - Line `442`: **`case 'RARE': return 'SUPERVISOR';`** *(Defect: conflates `RARE` rarity with `SUPERVISOR` leadership tier!)*
3. [`src/engine/card_importer.ts:362, 372-376`](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/card_importer.ts#L362-L376): Evaluates `isSupervisorFlag = Boolean(payload.isSupervisor || rarity === 'SUPERVISOR')` and emits `"Supervisor card cannot be classified as Work Study."` because `isWorkStudy === true / subtype === 'WORK_STUDY'`.

### 3.2 Complete Inventory of All 10 Blocked Definitions (`8` Unique Scans + `BRAIN` Var 1)

| # | Card Title | Var | Live Verification (`d5579239`) | Cost / Stats | Canonical Ability (`abilityId` & Engine Check) | Blocked Reason Confirmed |
| :-: | :--- | :---: | :--- | :---: | :--- | :--- |
| **1** | **`BRAIN`** | Var 1 | `Rarity: RARE` | `6` SH · `4/5` | `Snow Day` (`ABILITY_SNOW_DAY`, `RETURN_TO_HAND` — Valid) | `normalizeRarity('RARE') → 'SUPERVISOR'` conflict |
| **2** | **`DARIK CHAOS`** | 1/1 | `Rarity: RARE` | `6` SH · `4/5` | `Random Spotify Playlist` (`ABILITY_MYSTERY_USB_DRIVE`, `DRAW_CARDS` — Valid; NOT `UNKNOWN_EFFECT`) | `normalizeRarity('RARE') → 'SUPERVISOR'` conflict |
| **3** | **`DRE FRONT`** | 1/1 | `Rarity: RARE` | `8` SH · `7/5` | `Spotify Take over` (`ABILITY_SHORT_CIRCUIT`, `DAMAGE` — Valid) | `normalizeRarity('RARE') → 'SUPERVISOR'` conflict |
| **4** | **`DYLAN WRAY FRONT`** | 1/1 | `Rarity: RARE` | `4` SH · `3/4` | `Timmy Run` (`ABILITY_CAGE_LOCKDOWN`, `BUFF_STAT` — Valid) | `normalizeRarity('RARE') → 'SUPERVISOR'` conflict |
| **5** | **`RYANN WITCH`** | 1/1 | `Rarity: RARE` | `5` SH · `4/5` | `Rapid Return` (`ABILITY_HEAVY_FLIGHT_CASE`, `DAMAGE` — Valid) | `normalizeRarity('RARE') → 'SUPERVISOR'` conflict |
| **6** | **`STERN CARRARA`** | 1/1 | `Rarity: RARE` | `4` SH · `3/4` | `Cap Stone Order` (`ABILITY_HOT_LIGHTS`, `DAMAGE` — Valid) | `normalizeRarity('RARE') → 'SUPERVISOR'` conflict |
| **7** | **`SPIDER LEV`** | 1/1 | `Rarity: RARE` | `6` SH · `4/2` | `Successful scan` (`ABILITY_DIVINE_LANYARD`, `BUFF_STAT` `primaryValue: 0` — Valid; `GRANT_DAMAGE_SHIELD` is NOT used in `abilities.ts:394-402`) | `normalizeRarity('RARE') → 'SUPERVISOR'` conflict |
| **8** | **`IMPOSTER MATT`** *(Unconditionally Retained)* | Var 1 | `Rarity: RARE` | `3` SH · `3/4` | `Snow Day` (`ABILITY_SNOW_DAY`, `RETURN_TO_HAND` — Valid) | `normalizeRarity('RARE') → 'SUPERVISOR'` conflict |
| **9** | **`IMPOSTER MATT`** *(Unconditionally Retained)* | Var 2 | `Rarity: RARE` | `6` SH · `2/6` | `Timbits` (`ABILITY_TIMBITS`, `BUFF_STAT` — Valid) | `normalizeRarity('RARE') → 'SUPERVISOR'` conflict |
| **10** | **`TAYA CHAOS`** | 1/1 | `Rarity: RARE` | `5` SH · `4/2` | `Spotify Take over` (`ABILITY_SHORT_CIRCUIT`, `DAMAGE` — Valid) | `normalizeRarity('RARE') → 'SUPERVISOR'` conflict |

### 3.3 Smallest Safe Future Fix & Blast-Radius Verification

- **Fix Location (1 Line in Future Authorized Phase 9C):** In [`src/ui/archive/cardCompatibilityValidator.ts:442`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardCompatibilityValidator.ts#L442), change `case 'RARE': return 'SUPERVISOR';` to `case 'RARE': return 'DEPARTMENT_CHAIR';` (which is an explicit member of `VALID_RARITIES` in `card_importer.ts:82` and does **not** set `isSupervisorFlag` at `card_importer.ts:362`), while leaving `case 'SUPERVISOR': return 'SUPERVISOR';` intact so real `SUPERVISOR` + `WORK_STUDY` conflicts are still strictly rejected.
- **Unchanged Surface Check:** `EQUIPMENT`/`INCIDENT`/`POLICY` `RARE` cards have no `isWorkStudy` flag and already validate cleanly; `COMMON`, `UNCOMMON`, `SUPERVISOR`, and built-in cards are unaffected. Note: Unlocking all `10` definitions without first agreeing on a Multi-Variation Policy will immediately expose `BRAIN` Var 1 and both `IMPOSTER MATT` variations simultaneously, so Multi-Variation Policy (`R1–R2`) and the `RARE` fix should be coordinated together.

---

## 4. DELIVERABLE 4 — REVISED `TIMS EQUIPTMENT copy` (`CAFFINE!!!!!`) COMPATIBILITY INVESTIGATION

- **Retention Status:** **Unconditionally Retained** in the `69`-card imported collection (Scenario B exclusion superseded). No text, scan, or definition may be silently deleted.
- **Exact Runtime Behavior Verified in Code:**
  - In [`CreatePlayableCardModal.tsx:434-459`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/CreatePlayableCardModal.tsx#L434-L459), entering a custom string (`'CAFFINE!!!!!'`) not matching `ALL_OFFICIAL_ABILITIES_CATALOG` saves `abilityId: null`, `abilityName: 'CAFFINE!!!!!'`, and marks it in the UI as `"Custom Free-Text (Cosmetic / Archive Only)"`.
  - In [`cardCompatibilityValidator.ts:248-253`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardCompatibilityValidator.ts#L248-L253), missing/null `abilityId` without catalog match resolves to `abilities: []`.
  - Repository search (`grep -rn "CAFFINE\|CAFFEINE" src/`) confirms **0 occurrences** anywhere in engine, UI, or tests.
  - **Runtime Consequence:** The card is valid (`VALID_PLAYABLE`), equips onto friendly characters without crashing, and applies its passive stat bonus — **but** renders a confusing ability header (`CAFFINE!!!!!:`) with no gameplay effect when attached.
- **Preserved Director Options (Zero Invented Mechanics):**
  1. **Option 4A — Intentional Vanilla Stat-Only Equipment:** Keep `abilities: []`; clarify/hide the empty ability header (`CAFFINE!!!!!`) or format it clearly as flavor text so players are not misled into expecting an active trigger.
  2. **Option 4B — Map to Existing Canonical Equipment Ability:** Reassign `abilityId` via Archive/Edit to an existing canonical preset from `ALL_OFFICIAL_ABILITIES_CATALOG` (e.g., `ABILITY_EXPRESS_CHECKOUT` `"Express Checkout"`, `ABILITY_DIVINE_LANYARD` `"Successful scan"`, `ABILITY_REDBULL_CHUG`, etc.) matching the Director's intended flavor.
  3. **Option 4C — Design & Implement New `CAFFINE!!!!!` Mechanic:** Authorize a brand-new ability entry in `CANONICAL_ABILITY_CATALOG` in a future stage.
  - Note: Archive scan `TIMS_EQUIPTMENT.png` (`14.7 MB`, `0` variations) and `TIMS_EQUIPTMENT_BACK.png` remain untouched in Archive alongside `TIMS_EQUIPTMENT copy.png`.

---

## 5. DELIVERABLE 5 — REVISED POLICY TRIGGER PARITY INVESTIGATION

### 5.1 Root-Cause Asymmetry Verified in Source Code

| Pathway | `POLICY` Source Code | `CHARACTER` Comparison | `EQUIPMENT` Comparison |
| :--- | :--- | :--- | :--- |
| **Direct Hand Play (`PLAY_CARD`)** | [`src/engine/actions.ts:716-747`](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/actions.ts#L716-L747): Dispatches **ONLY `'ON_PLAY'`** (`L726`), with a legacy fallback for `emergency_override` (`L736-744`) if `ABILITY_EXECUTIVE_EXEMPTION` is absent. **Does NOT dispatch `'ON_DEPLOY'`.** | `actions.ts:857-882`: Dispatches **`'ON_PLAY'`** THEN checks suspension THEN dispatches **`'ON_DEPLOY'`**. | `actions.ts:788-812`: Dispatches **`'ON_PLAY'`** THEN dispatches **`'ON_DEPLOY'`**. |
| **Booking Queue Resolution (`QUEUE_CARD` → `SHIFT_START`)** | [`src/engine/turn_manager.ts:986-1010`](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/turn_manager.ts#L986-L1010): Dispatches **ONLY `'ON_DEPLOY'`** (`L991-998`, guarded by `.some(a => a.trigger === 'ON_DEPLOY')`). **Does NOT dispatch `'ON_PLAY'`.** | `turn_manager.ts:1064-1069`: Dispatches `'ON_DEPLOY'` (`QUEUE_CARD` design intentionally uses `'ON_DEPLOY'` only on queued characters, or symmetric per Director intent). | `turn_manager.ts:903-920`: Dispatches `'ON_DEPLOY'`. |

### 5.2 Complete Policy Card Impact Matrix

| Policy Card | Canonical Ability & Trigger | Behavior When Played From Hand | Behavior When Resolved From Queue | Status |
| :--- | :--- | :--- | :--- | :--- |
| **`UNDEAD SPENCER`** *(Imported, `1` SH `RARE`)* | `ABILITY_CAGE_LOCKDOWN` (**`Timmy Run`**, `trigger: 'ON_DEPLOY'`, `+2` Health `UNTIL_END_OF_TURN` to all friendly chars) | **BROKEN TODAY:** `actions.ts:726` skips `'ON_DEPLOY'` — grants `+0` Health buffer when played from hand. | **Works Today:** `turn_manager.ts:991` dispatches `'ON_DEPLOY'`. | Requires Parity Fix |
| **`AUDIO DISTRUPTION`** *(Imported, `POLICY`)* | `ABILITY_DISCIPLINARY_DISMISSAL` (**`Shift Exchange`**, `trigger: 'ON_PLAY'`, retire target enemy character) | **Works Today:** Verified live in Gate 7 (`74fce559`), prompts `TARGET_SELECTION`. | **BROKEN TODAY:** `turn_manager.ts:991` only dispatches `'ON_DEPLOY'`, skipping `'ON_PLAY'`. | Requires Parity Fix |
| **`Emergency Equipment Override`** *(Legacy Built-In `emergency_override`)* | `ABILITY_EXECUTIVE_EXEMPTION` (`trigger: 'ON_PLAY'`, bypass wait turns for queue) + fallback at `actions.ts:736-744` | **Works Today:** Fires via `ON_PLAY` (`L733`) or fallback (`L736`). | **BROKEN TODAY:** If queued, `turn_manager.ts:991` skips `'ON_PLAY'` and ignores `emergency_override`. | Requires Parity Fix + Double-Fire Guard |
| **Ongoing Phase Policies (`Strict Audit Checklist`, `Vac Time`, `Troubleshooting`, `Timbits`, `Forest of Century Stands`, Set 1 `bw-s1-033..036`)** | Triggers: `'START_OF_SHIFT'`, `'END_OF_SHIFT'`, or passive deployment checks (`abilities.ts:2526-2540`, `actions.ts:176-182,769`) | Dispatches `ON_PLAY`/`ON_DEPLOY` -> no matching abilities -> unaffected (`0` spurious triggers). | Same -> `0` spurious triggers. | Safe / Unaffected |

### 5.3 Duplicate-Trigger Verification & Smallest Safe Fix Specification

- **Will Dispatching Both `'ON_PLAY'` and `'ON_DEPLOY'` Cause Double-Triggers?**
  - **Catalog Safety Check:** Every canonical ability in `CANONICAL_ABILITY_CATALOG` (`abilities.ts:192-619`) defines **one single scalar `trigger` property** (`'ON_PLAY'` OR `'ON_DEPLOY'`, never an array of both). Therefore, sequential dispatch (`ON_PLAY` followed by suspension check followed by `ON_DEPLOY`) guarantees a single ability fires **at most once**.
  - **Verified Edge Case (`emergency_override` Fallback Guard):** In [`actions.ts:735-744`](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/actions.ts#L735-L744), if `emergency_override` already executed `ON_PLAY` or returned `pendingQueueResolutionScope`, the `!card.abilities?.some(...)` fallback must remain skipped so queue resolution cannot run twice. Also, if a future Policy ever uses `ABILITY_WORK_BFF` (`hasBeenPlayedBefore`), `resolveAbilitySource()` in `state.ts:1309-1371` should also check `activePolicy` (flagged in `STAGE9_OFFICIAL_SET_1_36_CARD_COMPATIBILITY_MATRIX.md`).
  - **Queue Parity Note:** Decide explicitly in `R5` whether queued Policies should fire `ON_PLAY` + `ON_DEPLOY` (making `UNDEAD SPENCER` and `AUDIO DISTRUPTION` reliable from both hand and queue) OR whether hand-played Policies fire both while queued Policies keep queue semantics (with explicit warning on `AUDIO DISTRUPTION`). Dispatching both symmetrically on `POLICY` (`actions.ts:726` + `turn_manager.ts:991`) with `isOperationSuspended(state)` check is the cleanest zero-surprise fix for imported Policies created via `CreatePlayableCardModal.tsx`.

---

## 6. DELIVERABLE 6 — REVISED `69` IMPORTED + `31` OFFICIAL SET 1 = `100` COLLECTION PROPOSAL

### 6.1 Strategic Trimming Rationale (`36 → 31` Official Set 1 Cards, `-5` Cards)

Because all `69` retained imported cards remain in the pool (dominated by **`50` non-Supervisor Characters** — `39+` vanilla `TECH` Student beaters in Cost `1–4` — while containing only **`7` Equipment**, **`4` Incidents**, **`2` Policies**, **`6` Supervisors**, and **`0` Faculty Characters**), shrinking Official Set 1 from `36` to `31` removes **`5` non-Supervisor Characters** while **preserving 100% of Supervisors (`5`), Equipment (`6`), Incidents (`7`), Policies (`4`), and all `3` Faculty Characters (`bw-s1-015, 018, 019`)**:

| Trimmed Slot (`-5`) | Card Name & Original Stats | Why Trimmed Here Instead of Trimming Spells / Equipment / Policies / Supervisors |
| :--- | :--- | :--- |
| **`bw-s1-007`** | *Double-Shift Trainee* (`TECH`, Cost `1`, `1/1`, `D4`: `SUMMON_TOKEN`) | Cost `1` already has `8` imported `TECH` Characters (including unconditionally retained `Cebastian Roberts FRONT` `1/1`); removes heaviest unimplemented engine subsystem (`SUMMON_TOKEN`). |
| **`bw-s1-008`** | *Overnight Return Clerk* (`FACILITIES`, Cost `2`, `2/2`, `D5`: `-2` Attack debuff) | Cost `2` already has `12` active imported Characters (including `ROB FRONT` & `ALI FRONT`); removes new negative Attack debuff requirement (`D5`). |
| **`bw-s1-010`** | *Cage Barcode Scanner* (`ADMIN`, Cost `2`, `2/3`, `Express Checkout` Draw 1) | `ADMIN` already has `12` imported cards + `7` retained Set 1 `ADMIN` cards; Set 1 Equipment `bw-s1-021` (*Coiled XLR Boom Lead*) already supplies `Express Checkout` card draw on Curve 2. |
| **`bw-s1-013`** | *Overdue Gear Collector* (`FACILITIES`, Cost `3`, `3/3`, `D6`: `ON_ATTACK` debuff) | Cost `3` is heavily saturated (`20` active + `1` blocked = `21` imported cards, including retained `DYLAN FRONT` & `BRAIN`); removes `ON_ATTACK` defender `TriggerContext` change (`D6`). |
| **`bw-s1-017`** | *Server Rack Custodian* (`ADMIN`, Cost `5`, `3/6`, `Guard` + `Happy Vicky`) | Redundant `ADMIN` defensive healing (`bw-s1-002` `ADMIN` Guard `3/7`, `bw-s1-012` `ADMIN` Guard `2/4` + `Gaffer Tape Patch`, plus imported `MEGA BOSS` `ADMIN` `Happy Vicky`). |

**Impact on Open Mechanic Work:** Trimming those 5 Characters immediately eliminates `3` new-mechanic blockers (`D4` Token Summon, `D5` Temporary Enemy Attack Debuff, `D6` `ON_ATTACK` Defender Context), reducing `NEW MECHANIC REQUIRED` cards in Official Set 1 from `11` down to **`8`** across only **`5` narrow decision clusters** (`D1`, `D3`, `D7`, `D9`, `D11`; plus optional `D2` on `bw-s1-004`).

### 6.2 Card-Type Breakdown (`69` Imported + `31` Official Set 1 = `100`)

| Card Category | Retained Imported (`69`) *(Var 1 baseline / [If Var 2 `VR MATT`])* | Official Set 1 (`31`) | Combined `100`-Card Pool (`Share`) | Design Assessment |
| :--- | :---: | :---: | :---: | :--- |
| **Supervisors (`SUPERVISOR`)** | **`6`** *(or `5`)* | **`5`** (`bw-s1-001`..`005`) | **`11`** (`11%`) *(or `10`)* | Balanced leadership: 1 Set 1 Supervisor per department + `6` (`5–6`) imported leads. |
| **Non-Supervisor Characters (`WORK_STUDY` / `FACULTY`)** | **`50`** *(or `51`)* | **`9`** (`6` Work Study + `3` Faculty) | **`59`** (`59%`) *(or `60`)* | Preserves all 50 retained imported characters plus high-utility Faculty, Infiltrators, Guards, and Anthems. |
| **Equipment (`EQUIPMENT`)** | **`7`** *(incl. `TIMS EQUIPTMENT copy`)* | **`6`** (`bw-s1-020`..`025`) | **`13`** (`13%`) | Doubles attachment density with Shields, Draw, Guard-grant, Shift, and Troubleshooting. |
| **Incidents (`INCIDENT`)** | **`4`** | **`7`** (`bw-s1-026`..`032`) | **`11`** (`11%`) | Essential tactical interaction: removal, bounce, AoE, gear bounce, Shift ramp, buff. |
| **Policies (`POLICY`)** | **`2`** (`AUDIO DISTRUPTION`, `UNDEAD SPENCER`) | **`4`** (`bw-s1-033`..`036`) | **`6`** (`6%`) | Triples ongoing/build-around Policies to make the `activePolicy` slot strategically meaningful. |
| **TOTAL PLAYABLE CARDS** | **`69`** *(Legacy 22 Excluded)* | **`31`** | **`100` (`100%`)** | **`70` (`70%`) Characters / `30` (`30%`) Non-Characters** |

### 6.3 Complete 31-Card Official Set 1 Roster Table

*(Design slot `#1–#31` shown alongside source proposal ref `bw-s1-xxx` from [`STAGE9_OFFICIAL_SET_1_CORRECTED_PROPOSAL.md`](./STAGE9_OFFICIAL_SET_1_CORRECTED_PROPOSAL.md).)*

| Set 1 Slot | Orig Ref ID | Card Name | Type / Subtype | Dept (`UI Label`) | Rarity | Cost | Stats / Bonus | Keywords | Canonical Ability / Open Decision (`abilities.ts`) | Set 1 Disposition |
| :-: | :--- | :--- | :--- | :--- | :--- | :-: | :-: | :--- | :--- | :--- |
| **1** | `bw-s1-001` | **Avery Chen, Lead Floor Coordinator** | `CHARACTER` / `SUPERVISOR` | `TECH` (`Student`) | `SUPERVISOR` | `5` | `3/6` | `Front Desk Guard` | `ABILITY_WORK_BFF` (`WORK BFF`: first play `+1/+1` to all friendly this turn) | `CORRECT TEXT` |
| **2** | `bw-s1-002` | **Marcus Vance, Chief Systems Architect** | `CHARACTER` / `SUPERVISOR` | `ADMIN` (`Tech`) | `SUPERVISOR` | `6` | `3/7` | `Front Desk Guard` | `ABILITY_BENCH_TEST` (`Troubleshooting`: `START_OF_SHIFT` random friendly `+1/+1` perm) | `CORRECT TEXT` |
| **3** | `bw-s1-003` | **Dean Evelyn Frost, Compliance Director** | `CHARACTER` / `SUPERVISOR` | `FACILITIES` (`Anti Workstudy`) | `SUPERVISOR` | `6` | `4/6` | `[]` *(or `Guard` Path B)* | **D1:** `ABILITY_STAGE_HAZARD` (`END_OF_SHIFT` `1` dmg random enemy) OR `ABILITY_HEAVY_FLIGHT_CASE` (`Rapid Return`) | `NEW MECHANIC REQUIRED` (`D1`) |
| **4** | `bw-s1-004` | **Sloane Mercer, Master Scheduler** | `CHARACTER` / `SUPERVISOR` | `BOOKING` (`CHAOS`) | `SUPERVISOR` | `5` | `3/5` | `[]` | **D2 (Ready Path A):** `ABILITY_RABBIT_IN_A_HAT` (`ON_SPELL_CAST` friendly `+1` ATK) *(Alt: `ABILITY_CLIPBOARD_AUDIT`)* | `REASSIGN EXISTING ABILITY` |
| **5** | `bw-s1-005` | **Director Zeke "The Void" Sterling** | `CHARACTER` / `SUPERVISOR` | `CHAOS` (`1/1`) | `SUPERVISOR` | `7` | `5/6` *(5/8 Path B)* | `Rush` | **D3:** `ABILITY_OVERLOAD_CIRCUIT` (`1` dmg all enemies) OR `ABILITY_HOT_LIGHTS` (`Cap Stone Order`) | `NEW MECHANIC REQUIRED` (`D3`) |
| **6** | `bw-s1-006` | **Lobby Check-In Monitor** | `CHARACTER` / `WORK_STUDY` | `ADMIN` (`Tech`) | `COMMON` | `1` | `1/3` | `Front Desk Guard` | `ABILITY_DIVINE_LANYARD` (`Successful scan`: block first incoming damage) | `CORRECT TEXT` |
| **7** | `bw-s1-009` | **Boom Pole Accompanist** | `CHARACTER` / `WORK_STUDY` | `TECH` (`Student`) | `COMMON` | `2` | `2/2` | `[]` | `ABILITY_ACTING_STUDENT` (`Acting Student`: `START_OF_COMBAT` other random friendly `+2/+2` perm) | `CORRECT TEXT` |
| **8** | `bw-s1-011` | **Waitlist Scalper** | `CHARACTER` / `WORK_STUDY` | `BOOKING` (`CHAOS`) | `UNCOMMON` | `2` | `3/1` | `Infiltration` | `ABILITY_EXPOSÉ_REPORT` (`Boss Dirt`: `ON_DEPLOY` `2` dmg enemy Supervisor) | `REASSIGN EXISTING ABILITY` |
| **9** | `bw-s1-012` | **Switchboard Triage Tech** | `CHARACTER` / `WORK_STUDY` | `ADMIN` (`Tech`) | `COMMON` | `3` | `2/4` | `Front Desk Guard` | `ABILITY_GAFFER_TAPE_PATCH` (`Gaffer Tape Patch`: `ON_DEPLOY` heal friendly `+3` HP) | `REASSIGN EXISTING ABILITY` |
| **10** | `bw-s1-014` | **Ghost-Shift Sub** | `CHARACTER` / `WORK_STUDY` | `CHAOS` (`1/1`) | `UNCOMMON` | `3` | `3/2` | `Infiltration` | `ABILITY_EMERGENCY_FUNDING` (`Shift Help`: `ON_PLAY` `+1` temp Shift) | `REASSIGN EXISTING ABILITY` |
| **11** | `bw-s1-015` | **Prof. Julian Vance, Acoustic Inspector** | `CHARACTER` / `FACULTY` | `FACILITIES` (`Anti Workstudy`) | `UNCOMMON` | `4` | `3/4` | `[]` *(HOLD Q8)* | **D7:** `ABILITY_ACADEMIC_PROBATION` (`-1/-1` enemy) OR `ABILITY_ROOT_CAUSE_ANALYSIS` (`Pin Access Removed` Silence) | `NEW MECHANIC REQUIRED` (`D7`) |
| **12** | `bw-s1-016` | **Greenroom Barista Intern** | `CHARACTER` / `WORK_STUDY` | `BOOKING` (`CHAOS`) | `UNCOMMON` | `4` | `3/4` | `[]` | `ABILITY_ROLLING_SOUND` (`Pin Over ride`: `ON_ATTACK` friendly `+1` ATK this turn) | `REASSIGN EXISTING ABILITY` |
| **13** | `bw-s1-018` | **Prof. Arthur Pendelton, Safety Marshal** | `CHARACTER` / `FACULTY` | `CHAOS` (`1/1`) | `RARE` | `7` | `5/6` | `[]` *(HOLD Q8)* | `ABILITY_SHORT_CIRCUIT` (`Spotify Take over`: `ON_DEPLOY` `2` dmg target enemy) | `REASSIGN EXISTING ABILITY` |
| **14** | `bw-s1-019` | **Prof. Helena Thorne, Archival Sovereign** | `CHARACTER` / `FACULTY` | `CHAOS` (`1/1`) | `RARE` | `8` | `6/8` | `Front Desk Guard` *(HOLD Q8)* | `ABILITY_CAGE_LOCKDOWN` (`Timmy Run`: `ON_DEPLOY` friendly `+2` HP this turn) | `REASSIGN EXISTING ABILITY` |
| **15** | `bw-s1-020` | **Laminated Pass Holder** | `EQUIPMENT` | `ADMIN` (`Tech`) | `COMMON` | `1` | `+0/+1` | `[]` | `ABILITY_DIVINE_LANYARD` (`Successful scan`: block first incoming damage) | `COMPATIBLE` |
| **16** | `bw-s1-021` | **Coiled XLR Boom Lead** | `EQUIPMENT` | `TECH` (`Student`) | `COMMON` | `2` | `+2/+0` | `[]` | `ABILITY_EXPRESS_CHECKOUT` (`Express Checkout`: `ON_DEPLOY` Draw 1) | `REASSIGN EXISTING ABILITY` |
| **17** | `bw-s1-022` | **Ergonomic Utility Harness** | `EQUIPMENT` | `FACILITIES` (`Anti Workstudy`) | `COMMON` | `2` | `+1/+2` | `Front Desk Guard` | Keyword Grant: `Front Desk Guard` | `COMPATIBLE` |
| **18** | `bw-s1-023` | **Calibration Signal Generator** | `EQUIPMENT` | `ADMIN` (`Tech`) | `UNCOMMON` | `3` | `+1/+3` | `[]` | `ABILITY_BENCH_TEST` (`Troubleshooting`: `START_OF_SHIFT` random friendly `+1/+1` perm) | `CORRECT TEXT` |
| **19** | `bw-s1-024` | **Master Override Keycard** | `EQUIPMENT` | `BOOKING` (`CHAOS`) | `UNCOMMON` | `3` | `+2/+1` | `[]` | `ABILITY_EMERGENCY_FUNDING` (`Shift Help`: `ON_PLAY` `+1` temp Shift) | `REASSIGN EXISTING ABILITY` |
| **20** | `bw-s1-025` | **Stabilized Gimbal Rig** | `EQUIPMENT` | `CHAOS` (`1/1`) | `RARE` | `4` | `+3/+2` | `[]` | **D8/D1:** `ABILITY_STAGE_HAZARD` (`END_OF_SHIFT` `1` dmg random enemy) OR `ABILITY_UNATTENDED_RODENT` (`NO shift coverage`) | `NEW MECHANIC REQUIRED` (`D8`) |
| **21** | `bw-s1-026` | **Triple-Shot Espresso Run** | `INCIDENT` | `BOOKING` (`CHAOS`) | `COMMON` | `1` *(balance watch)* | — | `[]` | `ABILITY_REDBULL_CHUG` (`Redbull Chug`: target friendly `+2/+3` until next turn) | `CORRECT TEXT` |
| **22** | `bw-s1-027` | **Mandatory Gear Recall** | `INCIDENT` | `FACILITIES` (`Anti Workstudy`) | `UNCOMMON` | `2` | — | `[]` | `ABILITY_WORKAROUND` (`Gear Return`: destroy enemy equipment, return host to hand) | `REASSIGN EXISTING ABILITY` |
| **23** | `bw-s1-028` | **Emergency Sub Requisition** | `INCIDENT` | `TECH` (`Student`) | `UNCOMMON` | `1` | — | `[]` | `ABILITY_BUDGET_REALLOCATION` (`Shift Help`: `+2` temp Shift — verify naming `S3`) | `REASSIGN EXISTING ABILITY` |
| **24** | `bw-s1-029` | **Booth Monitor Blowout** | `INCIDENT` | `ADMIN` (`Tech`) | `COMMON` | `2` | — | `[]` | `ABILITY_SHORT_CIRCUIT` (`Spotify Take over`: `2` dmg target character) | `REASSIGN EXISTING ABILITY` |
| **25** | `bw-s1-030` | **Breakroom Donut Drop** | `INCIDENT` | `CHAOS` (`1/1`) | `COMMON` | `2` | — | `[]` | `ABILITY_CAGE_LOCKDOWN` (`Timmy Run`: `+2` HP this turn to all friendly characters) | `REASSIGN EXISTING ABILITY` |
| **26** | `bw-s1-031` | **Breaker Panel Short** | `INCIDENT` | `FACILITIES` (`Anti Workstudy`) | `UNCOMMON` | `3` *(2 Path B)* | — | `[]` | **D3:** `ABILITY_OVERLOAD_CIRCUIT` (`1` dmg all enemies) OR `ABILITY_HOT_LIGHTS` (`Cap Stone Order`) | `NEW MECHANIC REQUIRED` (`D3`) |
| **27** | `bw-s1-032` | **Administrative Expulsion Notice** | `INCIDENT` | `BOOKING` (`CHAOS`) | `RARE` | `4` | — | `[]` | `ABILITY_DISCIPLINARY_DISMISSAL` (`Shift Exchange`: retire target enemy character) | `REASSIGN EXISTING ABILITY` |
| **28** | `bw-s1-033` | **Mandatory Rest Period Policy** | `POLICY` | `ADMIN` (`Tech`) | `UNCOMMON` | `2` | — | `[]` | **D9:** `ABILITY_CLEAR_CHECKOUT` (`END_OF_SHIFT` heal all friendly `1`) OR `ABILITY_BENCH_TEST` (`Troubleshooting`) | `NEW MECHANIC REQUIRED` (`D9`) |
| **29** | `bw-s1-034` | **Unannounced Safety Inspection** | `POLICY` | `FACILITIES` (`Anti Workstudy`) | `UNCOMMON` | `3` | — | `[]` | **D10/D1:** `ABILITY_STAGE_HAZARD` OR `ABILITY_STRICT_AUDIT` (`Strict Audit Checklist`) | `NEW MECHANIC REQUIRED` (`D10`) |
| **30** | `bw-s1-035` | **Peer Mentorship Charter** | `POLICY` | `TECH` (`Student`) | `RARE` | `3` | — | `[]` | **D11:** `ABILITY_PEER_MENTORSHIP` (`Work Study +1/+1`) OR `ABILITY_TIMBITS` (`END_OF_SHIFT` Work Study `+1` ATK) | `NEW MECHANIC REQUIRED` (`D11`) |
| **31** | `bw-s1-036` | **Wellness Stipend Directive** | `POLICY` | `BOOKING` (`CHAOS`) | `UNCOMMON` | `2` | — | `[]` | `ABILITY_VAC_TIME` (`Vac Time`: `END_OF_SHIFT` `+1` Player Health) | `REASSIGN EXISTING ABILITY` |

**Set 1 Compatibility Summary (`31` Cards):** `2` `COMPATIBLE` + `6` `CORRECT TEXT` + `15` `REASSIGN EXISTING ABILITY` = **`23` (`74.2%`) 100% Engine-Compatible Today**; **`8` (`25.8%`) `NEW MECHANIC REQUIRED`** (`5` open clusters `D1/D8/D10`, `D3`, `D7`, `D9`, `D11`, all with zero-engine-edit Path B fallbacks).

### 6.4 Recalculated Rarity, Shift Cost Curve, Department, and Combat Distributions (`69 + 31 = 100`)

#### A. Rarity Distribution (`100` Unique Source Identities)
| Rarity | Retained Imported (`69`, canonical Var 1 Sup / `BRAIN` Var 2 `UNCOMMON` baseline) | Official Set 1 (`31`) | Combined `100` Pool | Variation-Choice Sensitivity (`IMPOSTER MATT`, `VR MATT`, `BRAIN`) |
| :--- | :---: | :---: | :---: | :--- |
| **`SUPERVISOR`** | **`6`** (`JON`, `TOBIAS`, `MEGA BOSS`, `VR MATT` V1, `Fishing Vicky`, `Spider mom`) | **`5`** | **`11`** *(or `10`)* | `-1` if `VR MATT` uses Var 2 (`COMMON`). |
| **`RARE`** | **`14`** (`6` active non-Char + `7` single-var blocked Chars + `IMPOSTER MATT`) | **`5`** | **`19`** | **`19`** across all single-choice combinations; `+1` if `BRAIN` Var 1 (`RARE`) chosen instead of Var 2 (`UNCOMMON`). |
| **`UNCOMMON`** | **`8`** (`7` single-var + `BRAIN` Var 2 `UNCOMMON`) | **`12`** | **`20`** | `-1` if `BRAIN` Var 1 chosen. |
| **`COMMON`** | **`41`** (`41` single-var, incl. `ROB`, `Cebastian`, `DYLAN`) | **`9`** | **`50`** *(or `51`)* | `+1` if `VR MATT` uses Var 2 (`COMMON`). |
| **TOTAL** | **`69`** | **`31`** | **`100`** | **Invariant Total = `100`** |

#### B. Shift Cost Curve (`100` Unique Cards — Low / Mid / High Balance)
| Cost Tier | Retained Imported (`69`, Var 1 / `BRAIN` V2) | Official Set 1 (`31`) | Combined `100` Total | Combined % | Curve Role |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Cost `1`** | `8` | `4` | **`12`** | `12%` | Early tempo (`Lobby Monitor`, `Pass Holder`, `Sub Requisition`, `Espresso`, `Cebastian 1/1`) |
| **Cost `2`** | `12` | `9` | **`21`** | `21%` | Core early board, Equipment (`Boom Lead`, `Harness`), and cheap Incidents/Policies |
| **Cost `3`** | `21` *(or `20` if `IMPOSTER MATT` V2)* | `7` | **`28`** | `28%` | Peak mid-early curve (`39` imported/Set1 chars + utility spells/gear) |
| **Cost `4`** | `11` | `4` | **`15`** | `15%` | Midgame finishers (`Prof. Julian`, `Gimbal Rig`, `Expulsion Notice`, `STERN CARRARA`, `DYLAN WRAY`) |
| **Cost `5`** | `6` *(or `7` if `Spider mom` V2)* | `2` | **`8`** | `8%` | Early Supervisors (`Avery Chen`, `Sloane Mercer`, `RYANN WITCH`, `TAYA CHAOS`) |
| **Cost `6`** | `6` *(or `7` if `IMPOSTER MATT` V2)* | `2` | **`8`** | `8%` | Mid Supervisors & `RARE` beaters (`Marcus Vance`, `Dean Evelyn`, `DARIK`, `SPIDER LEV`) |
| **Cost `7`** | `2` *(or `1` if `Spider mom` V2)* | `2` | **`4`** | `4%` | Top-end bombs (`Director Zeke`, `Prof. Arthur Pendelton`) |
| **Cost `8`** | `1` (`DRE FRONT`) | `1` (`Prof. Helena`) | **`2`** | `2%` | Late finishers |
| **Cost `9–10`** | `2` (`JON` `9`, `VR MATT` `9`/`10`) | `0` | **`2`** *(to `3`)* | `2%` | High-cost imported bosses (`Fishing Vicky` V2 `10` if chosen) |
| **Bracket Summary** | Low `20` / Mid `32` / High `17` | Low `13` / Mid `11` / High `7` | **Low `33` / Mid `43` / High `24`** | **33% / 43% / 24%** | Smooth curve aligned with `aiDeckBuilder` Low/Mid/High deck targets |

#### C. Department / Faction Balance (`69` + `31` = `100`)
| Department (`UI Label`) | Confirmed Active Imported (`61` Unique) | Blocked `RARE` Imported (`8` Unique) | Official Set 1 (`31`) | Combined Visibility & Balance Role |
| :--- | :---: | :--- | :---: | :--- |
| **`TECH`** (`"Student"`) | **`43`** *(plus `Spider mom` V2 / `VR MATT` V2 alternates)* | Pending archive-UI dump for 7 single-var blocked RAREs *(Verify Phase 9B/9C)* | **`5`** | Set 1 supplies non-vanilla `TECH` glue (`Avery Chen`, `Boom Pole`, `Boom Lead`, `Sub Requisition`, `Charter`) rather than saturating beaters. |
| **`ADMIN`** (`"Tech"`) | **`12`** | `SPIDER LEV` (`ADMIN` per Archive title/context — verify in 9B/9C) | **`7`** | Anchors defensive `Guard` + `Troubleshooting` + `Successful scan` identity. |
| **`FACILITIES`** (`"Anti Workstudy"`) | **`2`** (`BRAIN` V2, `NOLAN RYAN`) | `IMPOSTER MATT` Var 1 (`FACILITIES` confirmed) + `DYLAN WRAY`/`RYANN WITCH`/`STERN CARRARA` unverified | **`6`** | Set 1 injects major `FACILITIES` interaction (`Dean Evelyn`, `Prof. Vance`, `Harness`, `Gear Recall`, `Breaker Short`, `Safety Inspection`). |
| **`BOOKING`** (`"CHAOS"`) | **`2`** (`BOOKING CENTER BABY`, `DOODLE FRONT`) | `IMPOSTER MATT` Var 2 (`BOOKING` per Archive) + `DARIK CHAOS`/`DRE FRONT`/`TAYA CHAOS` unverified | **`7`** | Expands `BOOKING` from 2 active cards into a full spell/tempo faction (`Sloane Mercer`, `Scalper`, `Barista`, `Keycard`, `Espresso`, `Expulsion`, `Wellness`). |
| **`CHAOS`** (`"1/1"`) | **`2`** (`LASERS FRONT`, `TOBIAS FRONT`) | `IMPOSTER MATT` Var 2 shown as `"1/1"` in Collection view (`BOOKING` in Archive modal) | **`6`** | Builds out `CHAOS` high-impact threats (`Director Zeke`, `Ghost-Shift Sub`, `Prof. Arthur`, `Prof. Helena`, `Gimbal Rig`, `Donut Drop`). |
| **TOTAL** | **`61`** | **`8`** *(Departments on 7 single-var RAREs honestly marked unverified until Phase 9B)* | **`31`** | **`100` Total** — Set 1 restores multi-department parity (`5 / 7 / 6 / 7 / 6`) against the `TECH`-heavy imported base. |

#### D. Combat Stats, Keyword Coverage & Ability Diversity
- **Imported Character Combat Profile (`48` Active Unique Characters):** Heavily clustered in Mid Attack/HP (`ATK`: `0:1, 1:6, 2:10, 3:15, 4:7, 5:7, 6:2`; `HP`: `1:1, 2:13, 3:6, 4:16, 5:4, 6:7, 7:1`) with **`39` of `48` vanilla** and only `1` non-Supervisor active Guard (`ROB FRONT` `0/4`), `0` `Rush`, `0` `Infiltration`, `0` `FACULTY`. Plus `8` blocked `RARE` Characters all carry real abilities (`Snow Day`, `Timbits`, `Spotify Take over`, `Random Spotify Playlist`, `Timmy Run`, `Rapid Return`, `Cap Stone Order`, `Successful scan`).
- **Official Set 1 Contribution (`31` Cards):** Supplies **`6` `Front Desk Guard`** sources (including `Equipment` Harness), **`1` `Rush`** Boss (`Director Zeke`), **`2` `Infiltration`** bypassers (`Waitlist Scalper`, `Ghost-Shift Sub`), **`3` `FACULTY`** Characters (`bw-s1-015, 018, 019`), and **`31/31` (`100%`) ability-or-keyword-bearing cards** — transforming vanilla beatdown matches into tactical board/resource gameplay without deleting a single imported character.

#### E. AI Deck Construction Compatibility (`src/ui/archive/aiDeckBuilder.ts`)
- Evaluated directly against [`aiDeckBuilder.ts:206-229`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiDeckBuilder.ts#L206-L229):
  - Requires `>= 1` Supervisor (`10–11` available across all `5` departments vs minimum `1`).
  - Requires `>= 15` unique non-Supervisors (`89–90` available vs minimum `15`).
  - **Multi-Variation AI Fix Dependency:** Resolving multi-variation policy (`Option C` or `Option B`) removes `2×` AI Supervisor selection bias on `Fishing Vicky` & `Spider mom` and eliminates `3–4` copy AI deck violations on `VR MATT`, `BRAIN`, and `IMPOSTER MATT`.
  - **Policy Parity Dependency:** Fixing `actions.ts` / `turn_manager.ts` ensures AI scripts casting or queueing `UNDEAD SPENCER` (`Timmy Run`) or `AUDIO DISTRUPTION` (`Shift Exchange`) actually resolve the intended board effect.
  - **No Hardcoded Legacy-22 Assumptions in AI:** Because `aiDeckBuilder.constructDeck(catalog)` dynamically selects from `bridge.getCollectionCards()`, replacing the legacy 22 built-in cards with the `31` Set 1 cards naturally shifts AI pools onto the `69 + 31 = 100` collection with `0` algorithm deadlocks (`12` Cost-1, `21` Cost-2, `28` Cost-3, `15` Cost-4, `14` Cost-5+ cards, plus `13` Equipment, `11` Incidents, `6` Policies).

---

## 7. DELIVERABLE 7 — UPDATED IMPLEMENTATION SEQUENCE & DEPENDENCY MAP

*(Replaces Action 5 `"Verify Scenario B"` with **`Verify 69-Card Retention Integrity`**; zero implementation is authorized yet.)*

```
[Phase 9A: Director Decisions Lock (R1–R9 + Set 1 D1/D2/D3/D7/D9/D11 + S1–S3)]
       │
       ▼
[Phase 9B: Pre-Work Backup (/tmp/), Baseline Suite Check, Saved-Deck & Blocked-Dept Read-Only Audit]
       │
       ▼
[Phase 9C: Imported Collection Readiness (Zero Cards Excluded)]
   ├── 9C-1: Fix normalizeRarity('RARE') in cardCompatibilityValidator.ts:442 (Unlocks 10 blocked defs / 8 unique scans)
   ├── 9C-2: Policy Trigger Parity (actions.ts:726 + turn_manager.ts:991 — Repairs UNDEAD SPENCER & AUDIO DISTRUPTION)
   ├── 9C-3: Apply Director Multi-Variation Identity Policy (Option C/B across VR MATT, Vicky, Spider mom, BRAIN, IMPOSTER MATT; honor isActive in cardBridge.ts:134)
   ├── 9C-4: Apply Director TIMS EQUIPTMENT copy (CAFFINE!!!!!) decision (non-destructive)
   └── 9C-5: GATE — Verify 69-Card Retention Integrity (All 69 retained incl. TIMS, IMPOSTER MATT, ROB, Cebastian, DYLAN active in Collection/Deck/AI; 79 scans intact)
       │
       ▼
[Phase 9D: Official Set 1 Implementation (31 Cards) + Legacy 22 Retirement]
   ├── 9D-1: Schema fixes S1–S3 (CreatePlayableCardModal FACULTY fix, cardBridge built-in isWorkStudy, BUDGET_REALLOCATION name) + any Director-approved Set 1 abilities
   ├── 9D-2: Register 31 Official Set 1 cards & retire legacy 22 built-in Official cards from active playable pool (with saved-deck migration handling)
   └── 9D-3: FINAL GATE — Verify 69 Imported + 31 Official Set 1 = 100 Playable Pool + Full AI / UI / Browser Acceptance
```

---

## 8. DELIVERABLE 8 — UPDATED REGRESSION & ACCEPTANCE-TEST PLAN

Baseline at program entry: **`1,158 / 1,158` passing tests across `380` suites**, **`tsc --noEmit` `0` errors**, **`npm run build` PASS**. When future implementation is authorized, every gate below must pass via real behavioral tests (never mock-only or static string assertions):

1. **`RARE` Character Validation Regression (`src/ui/archive/tests/`):**
   - Assert `cardCompatibilityValidator.validate()` accepts `RARE` `WORK_STUDY` and `RARE` `FACULTY` imported Characters (verifying all `10` previously blocked definitions validate with `VALID_PLAYABLE`).
   - Assert true `SUPERVISOR` + `isWorkStudy: true / subtype: 'WORK_STUDY'` is **still rejected** by `card_importer.ts:372`.
   - Assert `COMMON`, `UNCOMMON`, and non-Character `RARE` cards remain unchanged.
2. **Policy Trigger Parity Regression (`src/engine/tests/`):**
   - Assert playing `UNDEAD SPENCER` (`ON_DEPLOY` `Timmy Run`) from hand **and** resolving it from the Booking Queue each grant friendly characters `+2` Health buffer (`staminaBuffer`) **exactly once** and expire cleanly at `CLOCK_OUT`.
   - Assert playing `AUDIO DISTRUPTION` (`ON_PLAY` `Shift Exchange`) from hand **and** resolving it from the Booking Queue each prompt/resolve opposing character retirement **exactly once**.
   - Assert `Emergency Equipment Override` (`ON_PLAY` `Executive Exemption`) fires **exactly once** without double-executing the `actions.ts:736` fallback, and works when queued.
   - Assert ongoing phase Policies (`Strict Audit Checklist`, `Vac Time`, `Troubleshooting`, `Timbits`) emit zero spurious play/deploy triggers.
3. **69-Card Retention & Multi-Variation Identity Suite (`src/ui/archive/tests/`):**
   - Assert runtime imported count = **`69` unique imported cards** (`0` Scenario B exclusions; explicit assertions that `TIMS EQUIPTMENT copy`, `IMPOSTER MATT`, `ROB FRONT`, `Cebastian Roberts FRONT`, and `DYLAN FRONT` are present and deployable).
   - Assert zero `3`-copy `VR MATT` or `4`-copy `BRAIN` / `IMPOSTER MATT` legal deck bypasses in `DeckBuilderScreen`, `matchBridge`, and `aiDeckBuilder`, and zero `2×` Supervisor selection bias on `Fishing Vicky` & `Spider mom`.
   - Assert `Random 1` saved deck remains `30/30 Valid Roster` and all `79` Archive scan records remain intact.
4. **`TIMS EQUIPTMENT copy` In-Match Behavioral Test:**
   - Assert attaching `TIMS EQUIPTMENT copy` to a friendly character applies its stat bonuses cleanly in combat and executes whichever UI/ability behavior (`Vanilla` vs `Canonical` vs `New`) the Director selects.
5. **Final `69 + 31 = 100` Acceptance Gate (`Phase 9D`):**
   - Assert active `cardBridge.getCollectionCards()` equals **exactly `100` cards (`69` Imported + `31` Official Set 1, `0` legacy 22 active)**.
   - Run deterministic AI deck construction across all `6` AI difficulty tiers (`30` cards, `1` Supervisor, max `2` copies per ID, `100%` `matchBridge.validateRosterForMatch` pass).
   - Execute full Vitest suite (`100%` pass, `0` skipped), `npx tsc --noEmit` (`0` errors), `npm run build`, and live `http://localhost:3000/` browser verification with `0` console/page errors.

---

## 9. DELIVERABLE 9 — REMAINING UNRESOLVED DIRECTOR DECISIONS REGISTER (DIFFED FROM SCENARIO B)

### 9.1 Exact Diff From Superseded Scenario B Plan

| Topic | Previous Stage 9 Plan (`Scenario B`) | Revised Stage 9 Plan (`69 + 31 = 100`) | Change Status |
| :--- | :--- | :--- | :--- |
| **Fate of the `5` Cards (`TIMS EQUIPTMENT copy`, `IMPOSTER MATT`, `ROB FRONT`, `Cebastian Roberts FRONT`, `DYLAN FRONT`)** | Proposed excluding all 5 from active pool (`69 - 5 = 64`). | **All 5 unconditionally retained (`69` retained imported cards).** | **CLOSED BY DIRECTOR RULING** |
| **Verify Scenario B (`Action 5`)** | Planned check confirming 64 imported + 5 excluded. | **Removed & replaced** by `Verify 69-Card Retention Integrity`. | **REMOVED / REPLACED** |
| **Total Collection Arithmetic** | `64` Imported + `36` Official Set 1 = `100` | **`69` Retained Imported + `31` Official Set 1 = `100`** | **UPDATED** |
| **Set 1 Character Trims (`36 → 31`)** | `14` non-Sup Set 1 Characters (`11` `NEW MECHANIC REQUIRED`). | **`9` non-Sup Set 1 Characters** (`bw-s1-007, 008, 010, 013, 017` trimmed; eliminates `D4`, `D5`, `D6`, reducing open mechanic groups to `5 + D2`). | **NEW DECISION `R6`** |
| **12 Stage 7 `HOLD` Decisions (`Q1–Q8, E-23, E-25, E-27, E-28`)** | Preserved untouched. | Preserved untouched (`HOLD Q8` still omits live `"Tenured Immunity"` immunity text on `FACULTY` Set 1 cards). | **UNCHANGED** |

### 9.2 Open Director Decisions Required Before Future Implementation (`R1` – `R9`)

1. **`R1` — Multi-Variation Identity Architecture (`VR MATT`, `Fishing Vicky`, `Spider mom`, `BRAIN`, `IMPOSTER MATT`):**
   - Choose **`Option C` (Recommended: `1` active canonical variation per source card with alternate variation archived via `isActive: false` + `cardBridge.ts:134` honoring `isActive !== false`)** vs **`Option B` (Both active + shared `archiveId` deck cap)** vs **`Option A` (All variations separate, inflating active count to `74`)**.
2. **`R2` — Per-Group Canonical Variation Selections (Required if `R1 = Option C`):**
   - **`IMPOSTER MATT` (No unilateral recommendation — Explicit Choice Needed):** Var 1 (`3` SH `FACILITIES` `3/4` `Snow Day`) vs Var 2 (`6` SH `BOOKING`/`1/1` `2/6` `Timbits`).
   - Confirm suggested defaults for the other 4 groups: `VR MATT` (Var 1 `9` SH `SUPERVISOR` `5/4` `Boss Dirt` vs Var 2 `10` SH `COMMON` `6/6` `Boss Dirt`), `Fishing Vicky` (Var 1 `6` SH `6/6` `Front Desk Guard` vs Var 2 `10` SH `10/5` `Troubleshooting`), `Spider mom` (Var 2 `5` SH `4/5` `Graduating` vs Var 1 `7` SH `2/6` `Gaffer Tape Patch`), `BRAIN` (Var 2 active `3` SH `UNCOMMON` `3/4` `Snow Day` vs Var 1 `6` SH `RARE` `4/5` `Snow Day`).
3. **`R3` — `TIMS EQUIPTMENT copy` (`CAFFINE!!!!!`) Intent:**
   - Option A: Vanilla stat-only Equipment (clean/clarify `CAFFINE!!!!!` label), Option B: Assign existing canonical Equipment ability from `ALL_OFFICIAL_ABILITIES_CATALOG`, or Option C: Authorize a new `CAFFINE!!!!!` mechanic in a future stage.
4. **`R4` — Authorization of `RARE` Character Validation Fix:** Approve changing `case 'RARE': return 'DEPARTMENT_CHAIR'` in `cardCompatibilityValidator.ts:442`.
5. **`R5` — Authorization of Policy Trigger Parity Fix:** Approve symmetric `'ON_PLAY'` + `'ON_DEPLOY'` execution for `POLICY` cards across `actions.ts:726` and `turn_manager.ts:991` (with `emergency_override` double-fire guard).
6. **`R6` — Approval of Revised `31`-Card Official Set 1 Roster:** Confirm trimming `bw-s1-007`, `bw-s1-008`, `bw-s1-010`, `bw-s1-013`, `bw-s1-017` to pair `31` Official Set 1 cards with the `69` retained imports (`69 + 31 = 100`).
7. **`R7` — Remaining Set 1 New-Mechanic vs. Zero-Engine-Edit Path B Decisions (`D1/D8/D10`, `D2`, `D3`, `D7`, `D9`, `D11`):**
   - Decide Option A (add catalog/engine mechanic) vs Option B (zero-engine-edit canonical ability) for the `8` remaining flagged Set 1 cards (`bw-s1-003, 005, 015, 025, 031, 033, 034, 035`; plus optional `D2` `START_OF_SHIFT` draw vs `Rabbit in a Hat` on `bw-s1-004`).
8. **`R8` — Creation Pipeline Schema Alignments (`S1–S3`):** Approve fixing modal `FACULTY` overwrite (`CreatePlayableCardModal.tsx:167`), built-in default `isWorkStudy` (`cardBridge.ts:341-352`), and distinct `"Double Shift Help"` UI name for `ABILITY_BUDGET_REALLOCATION`.
9. **`R9` — Saved-Deck Migration Policy for Legacy 22 Official Card Retirement:** Decide how existing player decks referencing legacy 22 built-in card IDs should display/migrate when Set 1 replaces them (`Archive diagnostic warning + auto-replace prompt` vs `explicit one-time migration mapping`).
