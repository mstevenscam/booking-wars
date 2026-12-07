# BOOKING WARS — STAGE 9 IMPORTED COLLECTION CURATION & CARD IDENTITY DECISION REPORT

> [!IMPORTANT]
> **SUPERSEDED ON EXCLUSION & COLLECTION TARGET BY DIRECTOR DECISION (2026-11-24):**  
> The Scenario B exclusion recommendations below (`TIMS EQUIPTMENT copy`, `IMPOSTER MATT`, `ROB FRONT`, `Cebastian Roberts FRONT`, `DYLAN FRONT`) and Action 5 (`"Verify Scenario B"`) have been **unconditionally withdrawn and superseded**. All **`69`** unique imported source cards are retained, and the Stage 9 target is now **`69` Retained Imported + `31` Official Set 1 = `100`**.  
> See the authoritative updated plan: **[`STAGE9_REVISED_69_PLUS_31_COLLECTION_PLAN.md`](./STAGE9_REVISED_69_PLUS_31_COLLECTION_PLAN.md)** and **[`STAGE9_REVISED_69_RETAINED_IMPORTED_INVENTORY.csv`](./STAGE9_REVISED_69_RETAINED_IMPORTED_INVENTORY.csv)**. Historical sections below remain intact for audit traceability.

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Task Type:** Strictly Read-Only Curation & Card Identity Decision Preparation (`Implementation Authorization: NONE`)  
**Date:** 2026-11-24  
**Authoritative Starting Baseline:** [`STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md`](./STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md) (`ACCEPT`), [`STAGE9_IMPORTED_CARD_INVENTORY_APPENDIX.csv`](./STAGE9_IMPORTED_CARD_INVENTORY_APPENDIX.csv) (`84` rows)  
**Supporting Deliverables Created:**
- **69-Row Unique Source-Card Matrix:** [`STAGE9_IMPORTED_COLLECTION_CURATION_MATRIX.csv`](./STAGE9_IMPORTED_COLLECTION_CURATION_MATRIX.csv) (`69` unique source candidates = `1` row per unique source card)
- **Variation Group & Identity Analysis:** [`STAGE9_IMPORTED_VARIATION_GROUP_ANALYSIS.md`](./STAGE9_IMPORTED_VARIATION_GROUP_ANALYSIS.md)

---

## 1. Executive Summary

The accepted Stage 9 Reconciliation (`STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md`) proved that the live `http://localhost:3000/` UI figure of **`64` imported cards** is **not** a clean `64`-unique-card collection:
- Out of **`79` `archive_records`**, **`10`** are `Archived Only` (`8` card-back scans + `original.png` + `TIMS_EQUIPTMENT.png` duplicate) and **`69` are unique source-card candidates** with at least one `PlayableCardDefinition` (`74` playable variations total = `64×1 + 5×2`).
- Today, only **`61` unique source cards** enter gameplay (`59` `Confirmed Playable` + `2` `Partially Verified`), inflated to `64` UI entries by **`3` duplicate second variations** (`VR MATT`, `Fishing Vicky`, `Spider mom`), while **`8` additional unique source cards (`10` `RARE` `CHARACTER` definitions)** are locked out by the `normalizeRarity('RARE') → 'SUPERVISOR'` defect in [`src/ui/archive/cardCompatibilityValidator.ts:442`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardCompatibilityValidator.ts#L442).

**Core Curation Recommendation (Awaiting Director Approval — No Code or Data Modified):**
1. **Confirm `64` Imported Cards = `64` Unique Source Identities** (`1` active playable definition per unique source card; prune/archive duplicate variations **without** deleting original archive scans).
2. **Adopt Scenario B (`Maximize Unique Source-Card Diversity & Zero Saved-Deck Breakage`)**: Authorize the 1-line `normalizeRarity('RARE')` fix to unlock the valid `RARE` ability-bearing Characters, investigate/confirm `UNDEAD SPENCER`'s Policy `ON_DEPLOY` trigger gap, keep `1` canonical variation for each of the multi-variation Supervisors/Characters (`VR MATT`, `Fishing Vicky`, `Spider mom`, `BRAIN`), and **retire `5` weak/redundant/defective unique candidates from the active pool** (`TIMS EQUIPTMENT copy`, `IMPOSTER MATT`, `ROB FRONT`, `Cebastian Roberts FRONT`, `DYLAN FRONT`) while preserving all `79` archive scans intact.
   - **Zero Saved-Deck Impact on Active Deck `Random 1`:** None of the `5` pruned variations and none of the `5` Scenario B exclusions appear in your active `Random 1` roster (`30/30 Valid Roster`).

---

## 2. Reconciled 69-Card Unique Source Candidate Inventory

Every one of the **`69` unique source-card candidates** is documented once—with all 17 Section 4 fields and all 15 Section 11 CSV columns—in:
- **[`STAGE9_IMPORTED_COLLECTION_CURATION_MATRIX.csv`](./STAGE9_IMPORTED_COLLECTION_CURATION_MATRIX.csv)** (`69` data rows, `79 - 10 Archived Only = 69` unique `Source_Scan`s, summing `Variation_Count = 74`).

| Candidate Bucket | Unique Source Scans | Playable Definitions | Included in Live UI Today? | Status Breakdown |
| :--- | :---: | :---: | :---: | :--- |
| **Single-Variation Confirmed Playable** | **`55`** | `55` | Yes (`55`) | Active, valid, `1` variation each |
| **Single-Variation Partially Verified** | **`2`** | `2` | Yes (`2`) | `TIMS EQUIPTMENT copy` (`CAFFINE!!!!!`), `UNDEAD SPENCER` (`POLICY` `ON_DEPLOY` gap) |
| **Multi-Variation Active (`2` Active Vars Each)** | **`3`** | `6` | Yes (`6` UI slots!) | `VR MATT` (Sup+Com), `Fishing Vicky` (Sup+Sup), `Spider mom` (Sup+Sup) — inflates unique `61 → 64` |
| **Multi-Variation Mixed (`1` Active + `1` Blocked `RARE`)** | **`1`** | `2` | Var 2 Yes (`1`), Var 1 No | `BRAIN` (`UNCOMMON` `3` SH active; `RARE` `6` SH blocked — **contradicts Prompt §5 table claiming both were RARE**) |
| **Completely Blocked `RARE` Characters (`1` Var Each)** | **`7`** | `7` | No (`0`) | `DARIK CHAOS`, `DRE FRONT`, `DYLAN WRAY FRONT`, `RYANN WITCH`, `STERN CARRARA`, `SPIDER LEV`, `TAYA CHAOS` |
| **Completely Blocked `RARE` Multi-Var (`2` Blocked Vars)** | **`1`** | `2` | No (`0`) | `IMPOSTER MATT` (`3` SH `Snow Day` + `6` SH `Timbits`, both `RARE`) |
| **TOTAL CANDIDATE POOL** | **`69`** | **`74`** | **`64` UI entries (`61` unique)** | **`59` Confirmed + `2` Partially Verified + `8` Blocked Unique Scans (`10` blocked defs)** |

*(Zero additional duplicate groups exist among the 69 candidates; same-person cards like `CARRARA FRONT`/`STERN CARRARA`, `DYLAN FRONT`/`DYLAN WRAY FRONT`, `ROB FRONT`/`ROB AMBROSE-AUDU FRONT`/`hockeycard ROB`, and `ANTHONG ESTRIDGE`/`hockeycard_ANTHONG` are confirmed separate physical image scans.)*

---

## 3. Summary of Multi-Variation Groups & Card Identity / Two-Copy Analysis

Complete 12-point tables for all 5 groups and the 8-subsystem identifier trace are in [`STAGE9_IMPORTED_VARIATION_GROUP_ANALYSIS.md`](./STAGE9_IMPORTED_VARIATION_GROUP_ANALYSIS.md):
- **Identity & Copy-Limit Tracing:** `DeckBuilderScreen.tsx:485-519`, `savedDeckService.ts:381-415`, `aiDeckBuilder.ts:364-378,529-620`, `matchBridge.ts:184-249`, and `cardBridge.ts:126-135,251-252` ALL enforce uniqueness and 2-copy caps using `card.templateId || card.id` (`= playableCardId`), **not** `archiveId` or `displayName`.
- **Bypass Risk Proven:** Under current rules (Option A), `VR MATT` permits `1× Sup + 2× Com = 3` copies in a single deck, and fixing `normalizeRarity('RARE')` without pruning `BRAIN` / `IMPOSTER MATT` would immediately allow **`4` copies of `BRAIN` (`Snow Day`)** and **`4` copies of `IMPOSTER MATT`** in one deck, while `Fishing Vicky` & `Spider mom` each take `2×` weight in the AI Supervisor pool (`2+2+1` = 5 of 8 imported Supervisor slots!).
- **Safest Recommended Identity Architecture (Requires Director Approval — Option C):** Enforce **1 active playable definition per unique source card (`archiveId`)** for the curated `64`-card baseline (hiding/retiring extra variations via `isActive: false` + making `cardBridge.getImportedCards()` honor `isActive !== false`, matching `matchBridge.ts:236` & `aiDeckBuilder.ts:381`), preserving `playableCardId` everywhere else and checking saved decks first before retiring any variation ID.

---

## 4. Deep Investigation of the Two Partially Verified Cards (Section 7)

### A. `TIMS EQUIPTMENT copy` (`TIMS_EQUIPTMENT copy.png`, Equipment, `3` SH `UNCOMMON`, `CAFFINE!!!!!`)
- **Code Status (`CreatePlayableCardModal.tsx:434-459`, `cardCompatibilityValidator.ts:248-253`):** Typing a custom ability name not present in `ALL_OFFICIAL_ABILITIES_CATALOG` sets `abilityId: null` and labels it `"Custom Free-Text (Cosmetic / Archive Only)"`. `validateImportedCard()` resolves `abilities: []`.
- **Canonical Match & Cross-Reference Check:** `grep -rn "CAFFINE\|CAFFEINE" src/` returned `0` matches. Zero canonical abilities match `CAFFINE!!!!!` (the canonical caffeine ability is `Red bull` / `ABILITY_COFFEE_BREAK`, which heals Character HP, whereas this is Equipment). No other imported card references `CAFFINE!!!!!`.
- **Usability & Data Integrity Risk:** The card **can** be equipped as a vanilla stat Equipment without crashing, **but** displays a broken ability header (`CAFFINE!!!!!:`) with blank/quote effect text, misleading players into thinking it has a triggered ability. It also lives on a duplicate `" copy"` file (`1016.2 KB`) alongside the unused `14.7 MB` `TIMS_EQUIPTMENT.png` (`0` variations).
- **Evidence Needed for `Confirmed Playable` (If Kept):** Either strip the cosmetic `abilityName` so it clearly displays as vanilla Equipment OR map it cleanly to an approved canonical Equipment ability (e.g., `Successful scan` / `Inventory Check` / `Rapid Return`) and verify an attach test in-match.

### B. `UNDEAD SPENCER` (`UNDEAD SPENCER FRONT.png`, Policy, `1` SH `RARE`, `Timmy Run` / `ABILITY_CAGE_LOCKDOWN`)
- **Exact Trigger Asymmetry Found Across Engine Files:**
  - `src/engine/abilities.ts:297-307`: `ABILITY_CAGE_LOCKDOWN` (`Timmy Run`) defines `trigger: 'ON_DEPLOY'`, `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `+2` Health `UNTIL_END_OF_TURN`.
  - [`src/engine/actions.ts:716-732`](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/actions.ts#L716-L732): Playing a `POLICY` from hand executes **ONLY** `dispatchTriggers(state, 'ON_PLAY', ...)` — **`ON_DEPLOY` is NOT dispatched**. (Contrast with `CHARACTER` at `actions.ts:857-876` and `EQUIPMENT` at `actions.ts:788-807`, BOTH of which dispatch `ON_PLAY` **AND** `ON_DEPLOY`!)
  - [`src/engine/turn_manager.ts:991-1009`](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/turn_manager.ts#L991-L1009): Resolving a `POLICY` from the **Booking Queue** executes **ONLY** `dispatchTriggers(state, 'ON_DEPLOY', ...)` — **`ON_PLAY` is NOT dispatched**.
- **Root Classification:** This is a **general `POLICY` trigger-dispatch asymmetry between hand-play and queue-resolution**, NOT an isolated typo on `UNDEAD SPENCER`!
- **Other Policy Cards Affected Across the Collection:**
  1. **`AUDIO DISTRUPTION` (`POLICY`, `Shift Exchange`, `trigger: 'ON_PLAY'`):** Works when played directly from hand (verified live in Gate 7 `74fce559`), **fails to remove an enemy minion if queued** (`turn_manager.ts:991` skips `ON_PLAY`).
  2. **`Emergency Equipment Override` (`POLICY`, `Executive Exemption`, `trigger: 'ON_PLAY'`):** Special fallback at `actions.ts:736` handles hand-play even without `ABILITY_EXECUTIVE_EXEMPTION`, while if queued (`turn_manager.ts:991`), its `ON_PLAY` trigger is skipped.
  3. **Official / Future `END_OF_SHIFT` / `START_OF_SHIFT` Policies (`Forest of Century Stands` / `Strict Audit Checklist`):** Unaffected by this hand-vs-queue bug because phase triggers read `player.activePolicy.abilities` (`abilities.ts:2526-2540`) every shift.
- **Recommendation:** Keep `UNDEAD SPENCER` (it is an iconic unique scan already in your active `Random 1` roster!) as `Conditional Include` and schedule a **separate authorized Policy-trigger unification fix** (`actions.ts:726` + `turn_manager.ts:991` dispatching both `ON_PLAY` and `ON_DEPLOY` symmetrically like `CHARACTER` and `EQUIPMENT`, after checking that no existing Policy double-fires).

---

## 5. Three 64-Card Curation Scenarios (Starting From All 69 Unique Candidates)

### Scenario Comparison Table

| Metric | Scenario A *(Zero-Code-Change Conservative)* | **Scenario B *(RECOMMENDED — Diversity & Zero `Random 1` Impact)*** | Scenario C *(Ability-Density Quality)* |
| :--- | :---: | :---: | :---: |
| **Reaches `64` Unique Source Cards?** | **NO (`61` only — falls `3` short)** | **YES (`64` unique source cards)** | **YES (`64` unique source cards)** |
| **Total Playable Definitions Active** | **`61`** (dropping `3` active duplicates; keeping `3` active duplicates fakes `64`!) | **`64`** (`1` per source card; `5` duplicate 2nd vars pruned) | **`64`** (`1` per source card; `5` duplicate 2nd vars pruned) |
| **Currently `Confirmed Playable` Included** | **`59`** | **`56`** | **`55`** |
| **Currently `Partially Verified` Included** | **`2`** (`UNDEAD SPENCER`, `TIMS EQUIPTMENT copy`) | **`1`** (`UNDEAD SPENCER` conditional) | **`1`** (`UNDEAD SPENCER` conditional) |
| **Unlocked `RARE` Characters Included** | **`0`** (all `8` unique blocked scans left out) | **`7`** (`DARIK`, `DRE`, `DYLAN WRAY`, `RYANN WITCH`, `STERN CARRARA`, `SPIDER LEV`, `TAYA CHAOS`) | **`8`** (ALL `8`, incl. `1` canonical var of `IMPOSTER MATT`) |
| **Excluded Unique Source Cards (`69 - Total`)** | **`8`** (`DARIK`, `DRE`, `DYLAN WRAY`, `RYANN WITCH`, `STERN CARRARA`, `SPIDER LEV`, `TAYA CHAOS`, `IMPOSTER MATT`) | **`5`** (`TIMS EQUIPTMENT copy`, `IMPOSTER MATT`, `ROB FRONT`, `Cebastian Roberts FRONT`, `DYLAN FRONT`) | **`5`** (`TIMS EQUIPTMENT copy`, `Cebastian Roberts FRONT`, `DYLAN FRONT`, `GABYY FRONT`, `ROBBIE CAMERON FRONT`) |
| **Future Repairs / Verification Required** | `0` code repairs to keep `61`, **OR** cannot reach `64` unique cleanly without `RARE` fix! Wait — Policy trigger + `CAFFINE!!!!!` still need attention. | **1-line `normalizeRarity('RARE')` fix + variation pruning + `UNDEAD SPENCER` Policy trigger check** | **Same as Scenario B + Director must choose/design 1 canonical var of `IMPOSTER MATT`** |
| **Impact on Active Deck `Random 1`** | `0` cards broken (`TIMS` & dupes unused) | **`0` cards broken** (`Random 1` remains `30/30 Valid Roster`) | **`0` cards broken** (`Random 1` remains `30/30 Valid Roster`) |

### Detailed Rationale for the 5 Exclusions in Recommended Scenario B
Every excluded card's original image scan **remains safely preserved forever in `archive_records` and `archive_binaries`**, so zero historical scans or user art are ever deleted:

| # | Excluded Unique Source Card | Exclusion Type | Why It Is a Weaker Candidate (Evidence) | Code / Data Dependency |
| :-: | :--- | :--- | :--- | :--- |
| **1** | **`TIMS EQUIPTMENT copy`** (`TIMS_EQUIPTMENT copy.png`) | Technical Defect + `" copy"` File | Carries unsupported `abilityId: null` cosmetic label `CAFFINE!!!!!:` (`Partially Verified`), filename indicates temporary `" copy"` duplicate of `TIMS_EQUIPTMENT.png`, untested in live matches, not in `Random 1`. | Prune/hide definition (`archive_records` preserved). |
| **2** | **`IMPOSTER MATT`** (`IMPOSTER MATT.png`) | Blocked Draft Pair + Name Redundancy | Zero live match history, **both** variations are blocked conflicting `RARE` drafts (`3` SH `Snow Day` vs `6` SH `Timbits`) with no canonical choice yet, and `MATT` already has live-verified `MATT O FRONT` + `VR MATT` in Collection. | Keep both variations pruned/archived (`archive_records` preserved). |
| **3** | **`ROB FRONT`** (`ROB FRONT.jpg`) | Identity Redundancy + Unplayed Passive | **`3rd` Rob-named Character scan** (`ROB AMBROSE AUDU FRONT` and `hockeycard ROB` are already live-verified in Gate 7 and included in `Random 1`); passive `0/4` `Staging Order 1` wall untested in live play. | Prune/hide definition (`archive_records` preserved). |
| **4** | **`Cebastian Roberts FRONT`** (`Cebastian Roberts FRONT.jpg`) | Strictly Dominated Vanilla Stats | Cost `1`, `1/1` vanilla `TECH` Work Study — strictly weaker than `6` other Cost-`1` imported Characters (`ADAM BOWMAN` `1/2`, `AIDEN` `1/2`, `ALEX` `1/2`, `MATT O` `2/2`, `hockeycard WYATT` `1/3`, `hockeycard tess` `2/4`), untested live, not in `Random 1`. | Prune/hide definition (`archive_records` preserved). |
| **5** | **`DYLAN FRONT`** (`DYLAN FRONT.jpg`) | Weak Dominated Vanilla + First-Name Overlap | Cost `3`, `3/2` vanilla `TECH` Work Study — strictly dominated by **`10`** Cost-`3` `3/4` Characters in the same imported pool (`CARRARA`, `DIANA`, `ELIZA`, `IZZY`, `JAMES`, `LUCIA`, `hockeycard BRYNN`, `HOLLY EVANOFF`, `ISABELA`, `ROBBIE CAMERON` at Cost 2), overlaps with ability-bearing `DYLAN WRAY FRONT`, untested live, not in `Random 1`. | Prune/hide definition (`archive_records` preserved). |

*(Why Scenario A cannot responsibly hit `64`: with only `61` unique source cards currently passing validation, hitting `64` without fixing the `RARE` bug forces either keeping duplicate variations — violating unique identity — or failing the `64`-card target cleanly.)*

---

## 6. Official Set 1 Compatibility Analysis (Section 9)

Assuming future implementation achieves the target **`64` Curated Unique Imported + `36` Official Set 1 = `100` Total Playable Cards** (and removes legacy 22 Official cards per Stage 9 target):
1. **Existing Deck Validity & Saved Decks:** Active user deck **`Random 1`** loses `0` imported cards under Scenario B/C (note `Random 1` currently includes `4` legacy Official cards `Sarah`, `Marcus`, `Freelance Grip`, `Industrial Gaffer Tape` which would be affected ONLY later when legacy 22 Official cards are removed in Set 1 Stage). Legacy Nov 20 test decks already have missing archive references.
2. **Collection Filters:** Fixing `normalizeRarity('RARE')` makes `Collection -> IMPORTED -> RARE` show **`RARE` Characters + `RARE` Incidents/Equipment/Policies** (`12` `RARE` imports instead of `6`), eliminating the empty `0`-Character `RARE` bug.
3. **AI Deck Construction & Type Composition (`64` Imported + `36` Official Set 1 = `100` Total):**
   - Pruning `Fishing Vicky` & `Spider mom` duplicates removes their `2×` Supervisor selection bias; unlocking `7–8` `RARE` Characters fixes the over-concentration of vanilla `TECH` beaters in AI decks.
   - **Verified Scenario B Card-Type Breakdown (`64` Unique Imported Cards):** **`6` Supervisors** (`JON FRONT`, `TOBIAS FRONT`, `MEGA BOSS`, `VR MATT` [if Var 1 Sup kept; `5` if Var 2 Common kept], `Fishing Vicky`, `Spider mom`) + **`46` Work Study Characters** + **`6` Equipment** (`ANIME LIGHT METER`, `BROKEN GEAR`, `GRIFF FRONT`, `KYLO FRONT`, `TOBY FRONT`, `FIN CAMERA`) + **`4` Incidents** (`BOOKING CENTER BABY FRONT`, `DOODLE FRONT`, `LASERS FRONT`, `BELLA SPELL`) + **`2` Policies** (`AUDIO DISTRUPTION`, `UNDEAD SPENCER`) = **`64`**.
   - **Combined Target Pool With Official Set 1 (`+36`: `5` Sups, `14` Characters, `6` Equipment, `7` Incidents, `4` Policies):** **`11` Supervisors + `60` Characters + `12` Equipment + `11` Incidents + `6` Policies = `100` Total Playable Cards**.
4. **Approved Ability Definitions & Official Set 1 Validation Intersection:** Imported cards continue using canonical IDs without modifying any ability definition, and Official Set 1 IDs (`bw-s1-001..036`) remain 100% distinct from `play-*` imported IDs. Notice also that if Official Set 1 `RARE` `CHARACTER` cards (`bw-s1-015`, `018`, `019` `FACULTY` Characters; or `RARE` Work Study Characters if any use the shared validator) ever pass through [`cardCompatibilityValidator.ts:442`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardCompatibilityValidator.ts#L442), `normalizeRarity('RARE') → 'SUPERVISOR'` must be fixed first so non-Supervisor `RARE` Characters are never misclassified as `SUPERVISOR` during roster/deck checks.

---

## 7. Director Decision Register (All 9 Required Decisions — Awaiting User Approval)

| ID | Question | Options | AG Recommendation | Supporting Evidence | Consequences & Blocking Status |
| :-: | :--- | :--- | :--- | :--- | :--- |
| **D1** | Does the `64` imported-card target mean **`64` unique source-card identities** (`1` card per physical source identity)? | **1A.** Yes — `64` unique source cards (`1` playable definition each).<br>**1B.** No — `64` variation definitions (allowing duplicates to count). | **1A** (`64` unique source identities) | `61` unique source cards vs `64` entries today only happened via `3` multi-variation splits + `10` blocked `RARE` Characters. | **1A** keeps `64 + 36 = 100` honest; **1B** shrinks true unique roster diversity and invites 4-copy deck exploits. **BLOCKING for `64`-card lock.** |
| **D2** | Should multiple playable variations of one source scan count separately for 2-copy limits? | **2A.** Retiring duplicates leaves 1 variation per scan (`playableCardId` stays valid).<br>**2B.** Keep multi-variations but enforce cross-variation copy limits by `archiveId`.<br>**2C.** Keep current per-`playableCardId` caps (allows `3–4` copies). | **2A** (1 active variation per scan; Option C identity policy) | `DeckBuilderScreen.tsx:485`, `aiDeckBuilder.ts:529`, `matchBridge.ts:193` all key by `playableCardId`. | **2A** requires 0 engine/deckbuilder rewrites and prevents `3–4` copy loopholes (`BRAIN`, `VR MATT`, `IMPOSTER MATT`). **BLOCKING if any multi-var is kept.** |
| **D3** | Should `Supervisor` and `Character` variations of the same source scan (`VR MATT`) share one identity (and keep 1 canonical version)? | **3A.** Treat as same source identity and retain **Var 1 `SUPERVISOR`** (`9` SH `5/4` `Boss Dirt`).<br>**3B.** Treat as same source identity and retain **Var 2 `COMMON`** (`10` SH `6/6`).<br>**3C.** Treat separately (allows `1× Sup + 2× Com = 3× VR MATT`). | **3A** (`VR MATT` as 1 card, retaining Var 1 `SUPERVISOR`) | Live UI shows identical name/art; `VR MATT` already sits cleanly in the imported Supervisor lineup. | Eliminates `1× Sup + 2× Com` triple-copy `VR MATT` in one deck. **BLOCKING for `VR MATT` curation.** |
| **D4** | Which canonical variation should be retained (or should any group retain both) across the **5 multi-variation groups**? | **4A (Recommended).** Retain **1 canonical variation per scan**: `VR MATT` Var 1 (`9` SH `SUP`), `Fishing Vicky` Var 1 (`6` SH `6/6` Guard), `Spider mom` Var 2 (`5` SH `4/5` `Graduating`), `BRAIN` Var 2 (`3` SH `UNCOMMON` `Snow Day`), `IMPOSTER MATT` Var 2 (`6` SH `Timbits` — only if Scenario C).<br>**4B.** Custom pick per group or keep 2 variants in Collection (`>64` defs). | **4A** (1 canonical variation per source scan) | Fixes `2×` Supervisor AI weighting (`Fishing Vicky`, `Spider mom`) and eliminates `4`-copy post-fix risk (`BRAIN`, `IMPOSTER MATT`). | Keeps `archive_records` intact; sets non-canonical duplicates to `isActive: false` (or archives them cleanly). **BLOCKING for `64`-card lock.** |
| **D5** | Which **5 of the 69 unique source candidates** should be excluded from the active 64-card pool? | **5A (Scenario B — Recommended):** `TIMS EQUIPTMENT copy`, `IMPOSTER MATT`, `ROB FRONT`, `Cebastian Roberts FRONT`, `DYLAN FRONT`.<br>**5B (Scenario C):** `TIMS EQUIPTMENT copy`, `Cebastian Roberts FRONT`, `DYLAN FRONT`, `GABYY FRONT`, `ROBBIE CAMERON FRONT` (keeps 1× `IMPOSTER MATT`).<br>**5C:** Director custom 5. | **5A (Scenario B)** | All 5 Scenario B exclusions are untested live, NOT in `Random 1`, and have stronger/already-verified alternatives on the roster (`ROB`, `MATT`, `DYLAN WRAY`, 1-drops). | Preserves `100%` of `Random 1`, maximizes distinct people/mechanics, keeps `79` raw scans intact in Archive. **BLOCKING for `64`-card lock.** |
| **D6** | How should the **10 blocked `RARE` Character definitions (`8` unique scans)** be treated? | **6A (Recommended).** Authorize the 1-line `cardCompatibilityValidator.ts:442` fix (`RARE` != `SUPERVISOR`) + include the `7–8` unique `RARE` Characters while pruning `BRAIN` Var 1.<br>**6B.** Re-tag those `10` cards to `UNCOMMON` in IndexedDB instead of fixing the bug.<br>**6C.** Leave blocked (`61` unique max). | **6A** (Fix `normalizeRarity('RARE')` bug properly) | `CreatePlayableCardModal.tsx` explicitly offers `RARE` on Characters without being `SUPERVISOR`, and `validateImportedCard()` already enforces Work Study rules cleanly when rarity isn't falsified to `SUPERVISOR`. | Unblocks `7–8` ability-bearing non-TECH Characters cleanly; must accompany duplicate pruning so `BRAIN` Var 1 / `IMPOSTER MATT` don't inflate Collection > `64`. **BLOCKING for `64`-card lock.** |
| **D7** | Should **`TIMS EQUIPTMENT copy`** (`CAFFINE!!!!!`) be excluded or retained conditionally? | **7A (Recommended).** Exclude from active `64` (`Archive` scan preserved).<br>**7B.** Conditional retain: strip `CAFFINE!!!!!` text or assign canonical Equipment ability and test in match. | **7A** (Exclude) or **7B** only if Director adds an Equipment ability | Cosmetic `abilityId: null` text prints a blank effect (`CAFFINE!!!!!:`); filename is a `" copy"` of `TIMS_EQUIPTMENT.png`. | Avoids broken card text in Collection; zero impact on `Random 1`. **Non-blocking if Scenario B/C chosen, blocking if Director wants it kept.** |
| **D8** | Does **`UNDEAD SPENCER`** require a separate `POLICY` `ON_DEPLOY` trigger investigation before counting it `Confirmed Playable`? | **8A (Recommended).** Yes — authorize a targeted Policy trigger audit/fix (`actions.ts:726` vs `turn_manager.ts:991`) and retain `UNDEAD SPENCER` unconditionally once fixed.<br>**8B.** Keep as-is (`Timmy Run` triggers only when queued via `turn_manager.ts:991`, not from hand).<br>**8C.** Re-tag `UNDEAD SPENCER` to a `START_OF_SHIFT` / `ON_PLAY` Policy. | **8A** (Targeted Policy trigger investigation & parity check) | Directly observed in Gate 7 (`74fce559`) and proven in `actions.ts:726` (`ON_PLAY` only) vs `turn_manager.ts:991` (`ON_DEPLOY` only). Also affects queued `AUDIO DISTRUPTION`. | Ensures both `UNDEAD SPENCER` and `AUDIO DISTRUPTION` behave consistently from hand and queue. **Blocking for `UNDEAD SPENCER` full `Confirmed Playable` status.** |
| **D9** | Are saved-deck compatibility safeguards required before retiring/filtering duplicate variations? | **9A (Recommended).** Yes — use non-destructive `isActive: false` filtering (have `cardBridge.getImportedCards()` respect `isActive !== false`) + run a saved-deck reference audit warning if any legacy deck references a retired ID.<br>**9B.** Hard-delete retired variations from IndexedDB. | **9A** (Non-destructive `isActive: false` + saved-deck audit) | Zero `Random 1` breakage verified; preserves recovery ability and protects user data per `AGENTS.md`. | Zero permanent data loss; keeps IndexedDB recoverable. **BLOCKING before any variation retirement runs.** |

---

## 8. Outstanding Technical Risks & Recommended Next Step

1. **Do NOT implement `normalizeRarity('RARE')` in isolation before deciding D2/D4:** Fixing `cardCompatibilityValidator.ts:442` without first handling `BRAIN` Var 1 (`6` SH `RARE`) and `IMPOSTER MATT` Var 1 & 2 (`RARE`) would immediately inflate `Collection -> IMPORTED` from `64` to **`74`** and enable **4-copy `BRAIN` and `IMPOSTER MATT` decks**.
2. **`cardBridge.ts:134` `isActive` Gap:** `cardBridge.getImportedCards()` must check `playable.isActive !== false` (already enforced by `matchBridge.ts:236` and `aiDeckBuilder.ts:381`) if `isActive: false` is used for non-destructive curation.
3. **Recommended Sequence Upon Director Approval:** Approve Decisions **`D1–D9`** → Execute a focused, separately authorized curation & bug-fix milestone (fix `normalizeRarity('RARE')`, fix `cardBridge` `isActive` check, resolve `UNDEAD SPENCER` `POLICY` `ON_DEPLOY` parity, apply Director's curated `64`-unique-card variation set non-destructively, and verify via tests + live browser) → Lock the verified `64`-card imported baseline alongside Official Set 1 (`36` cards).


---

## 9. Independent Read-Only Review Record (Section 12)

- **Reviewer:** `stage9-curation-qa` (`Gemini 4 Hydrogen (Medium)`, strictly read-only: `0` files modified/created/deleted, `0` DB/storage writes, `0` Git commands).
- **Verdict (`2026-11-24`, Board `#71`):** **`ACCEPT`** across all **10** Section 12 criteria:
  1. `69`-row CSV closure verified (`69` unique `Stable_Source_Identity`s, `69` unique `Source_Scan`s, `sum(Variation_Count) = 74`, `0` overlap with the `10` `Archived Only` scans).
  2. All 5 multi-variation groups verified (confirming `BRAIN_FRONT.png` has 1 active `UNCOMMON` + 1 blocked `RARE`, correcting the prompt's `2 RARE` assumption).
  3. Zero additional duplicate `archiveId`s exist among same-person distinct scans.
  4. Scenario B (`64` unique source identities = `56` Confirmed + `1` Partially Verified + `7` unlocked `RARE` Characters; `6` Sups + `46` non-Sup Chars + `6` Equip + `4` Inc + `2` Pol) verified.
  5. All Scenario B & C exclusion rationales verified against gameplay stats/testing/name overlap evidence.
  6. Two-copy / identity code trace verified across `cardBridge.ts`, `DeckBuilderScreen.tsx`, `savedDeckService.ts`, `aiDeckBuilder.ts`, `matchBridge.ts`, and `cardCompatibilityValidator.ts`.
  7. Saved-deck compatibility (`Random 1` zero breakage, `savedDeckService.ts:410-416`, `cardBridge.ts:134` `isActive` gap) verified.
  8. Blocked `RARE` Characters, `TIMS EQUIPTMENT copy` (`CreatePlayableCardModal.tsx:434-459`), and `UNDEAD SPENCER` Policy `ON_PLAY` vs `ON_DEPLOY` asymmetry (`actions.ts:716-732` vs `turn_manager.ts:991-1009`) verified.
  9. Consistent unique-source counting across Scenarios A (`61`), B (`64`), and C (`64`) verified.
  10. Complete 9-item Director Decision Register (`D1–D9`) verified.
