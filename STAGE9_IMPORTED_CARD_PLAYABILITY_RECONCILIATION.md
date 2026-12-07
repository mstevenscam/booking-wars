# BOOKING WARS — STAGE 9 IMPORTED CARD PLAYABILITY RECONCILIATION
## Authoritative Strictly Read-Only Evidence Audit (`2026-11-24`)

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Mode:** Strictly Read-Only Investigation (Zero Source, Card, Database, Artwork, or Git Modifications)  
**Date:** 2026-11-24  
**Complete 84-Row Machine-Readable Appendix:** [STAGE9_IMPORTED_CARD_INVENTORY_APPENDIX.csv](./STAGE9_IMPORTED_CARD_INVENTORY_APPENDIX.csv) *(also mirrored in [STAGE9_IMPORTED_COLLECTION_64_CARD_MATRIX.md](./STAGE9_IMPORTED_COLLECTION_64_CARD_MATRIX.md))*

---

## A. Executive Summary

> [!CAUTION]
> **FINAL STAGE 9 RECOMMENDATION: `2. 64 Imported Cards Not Confirmed`**  
> Although `Collection -> IMPORTED` and `Deck Builder -> IMPORTED` in `http://localhost:3000/` display **`64` cards**, forensic evidence proved that **`64` is an accidental numerical coincidence caused by two offsetting defects**:
> 1. **Double-Counting of `3` Multi-Variation Duplicates (`61` unique source cards → `64` runtime entries):** `VR MATT`, `Fishing Vicky`, and `Spider mom` each have **2 distinct valid playable variations** from the same source scan active simultaneously in `Collection`, `Deck Builder`, and `AI Deck Pool`.
> 2. **Unintentional Code-Bug Exclusion of `10` Imported `RARE` `CHARACTER` Variations (`8` Unique Source Cards Completely Locked Out):** Every imported `RARE` `CHARACTER` created via `CreatePlayableCardModal.tsx` (`BRAIN` Var 1, `DARIK CHAOS`, `DRE FRONT`, `DYLAN WRAY FRONT`, `RYANN WITCH`, `STERN CARRARA`, `SPIDER LEV`, `IMPOSTER MATT` Var 1 & Var 2, `TAYA CHAOS`) is **silently rejected** because [`cardCompatibilityValidator.ts:442`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardCompatibilityValidator.ts#L442) maps UI `'RARE'` → engine `'SUPERVISOR'`, colliding with [`src/engine/card_importer.ts:372-376`](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/card_importer.ts#L372-L376) (`"Supervisor card cannot be classified as Work Study."`).

### Independently Verified Counts (`http://localhost:3000/`, `2026-11-24`)

| Category / Metric | Verified Count | Exact Meaning & Proof |
| :--- | :---: | :--- |
| **Archive Records (`archive_records`)** | **`79`** | `Archive -> Historical Card Scans (79)` (`74.6 MB` IndexedDB footprint; `817e37bd`, `step_30.json`) |
| **Unique Source Cards With >= 1 Playable Definition** | **`69`** | `79` archive scans minus `10` zero-variation scans (`64` scans × `1` variation + `5` scans × `2` variations) |
| **Playable Definitions / Variations (`playable_definitions`)** | **`74`** | `Archive -> Digital Playable Variations (74)` (`64 × 1 + 5 × 2 = 74`; `817e37bd`, `d5579239`) |
| **Runtime Collection / Deck Builder / AI Entries (`VALID_PLAYABLE`)** | **`64`** | `Collection -> IMPORTED (64)` (`86` Total = `22` Official + `64` Imported; `8` Supervisors, `6` Rares [0 Characters!], `8` Uncommons, `42` Commons) & `Decks -> IMPORTED (64)` |
| **Confirmed Playable (Unique Source Cards — Section 6)** | **`59`** | Unique valid source cards in Collection excluding `2` Partially Verified (`TIMS EQUIPTMENT copy`, `UNDEAD SPENCER`) and `3` multi-variation duplicates (`59 + 2 + 3 = 64` runtime entries). |
| **Partially Verified** | **`2`** | (1) `TIMS EQUIPTMENT copy` (valid `EQUIPMENT` in Collection/Deck Builder, custom ability label `CAFFINE!!!!!` not in `CANONICAL_ABILITY_CATALOG` and untested in match); (2) `UNDEAD SPENCER` (`1`-Shift `POLICY` whose printed ability `Timmy Run` `ON_DEPLOY` `+2` Health omits firing on hand-play per `actions.ts:726`, confirmed live in `74fce559`, executing `ON_DEPLOY` only if queued via `turn_manager.ts:991`). |
| **Archived Only** | **`10`** | Scans with `0` playable definitions: `8` standalone card-back scans (`ANIME BACK.jpg`, `BOOKING CENTER BABYback.jpg`, `DIANA BACK.png`, `hockeycard_PARSA_back copy.png`, `james cardback.jpg`, `NOLAN RYAN BACK.png`, `ROB BACK.jpg`, `TIMS_EQUIPTMENT_BACK.png`), `original.png`, and `TIMS_EQUIPTMENT.png` (14.7 MB duplicate) |
| **Intentionally Excluded** | **`0`** | Zero playable definitions are excluded by an intentional design rule (all `10` exclusions are caused by the `normalizeRarity('RARE') → 'SUPERVISOR'` code bug) |
| **Invalid / Incomplete** | **`10`** | All `10` imported `RARE` `CHARACTER` definitions rejected by `cardCompatibilityValidator.ts:442` (`8` unique source cards completely locked out + `1` extra var on `BRAIN_FRONT.png` + `1` extra var on `IMPOSTER MATT.png`) |
| **Duplicate** | **`3`** | Second valid variations sharing source scan + title: `VR MATT` (`play-1795460211769-7byjd`), `Fishing Vicky` (`play-1795460248386-0s8k6`), `Spider mom` (`play-1795460290939-43ldt`) |
| **64 Unique Imported Playable Cards Target Confirmed?** | **NO (`59` Confirmed + `2` Partially Verified unique today; `69` unique scans once `RARE` bug is fixed)** | See Section I |

*Clean-Profile vs. Persisted Profile Distinction:* On an isolated **clean browser profile** (`http://127.0.0.1:3098/`, Stage 8 Gate 2), IndexedDB starts completely empty (`0` `archive_records`, `0` `playable_definitions`, `0` imported cards; only `22` built-in Official cards exist). All `79 / 74 / 64` counts above apply strictly to the **persisted `http://localhost:3000/` `BookingWarsArchiveDB`**.

---

## B. Reconciliation of Previous Reports (`64/19/45` and `79/74/64/10`)

| Source Report & Claim | Verdict | Exact Explanation |
| :--- | :---: | :--- |
| **`64` archive scans / `19` playable / `45` unconverted** *(Earlier Stage 9 audit)* | **Outdated (Stale Nov 20 Snapshot)** | Accurately reflected `http://localhost:3000/` on **Nov 20, 2026 (`19:40Z`)** (`0ffa11b1`). Between Nov 20 and Nov 23, the user converted the remaining front scans, uploaded `15` additional scans (`64 → 79`), created 2nd variations on `5` scans (`→ 74` variations), and updated several card definitions. Earlier Stage 9 markdown reports inherited those Nov 20 counts without querying live IndexedDB. |
| **`79` archive scans** *(Later Stage 9 report)* | **Accurate (`archive_records`)** | Raw image/scan records in `archive_records`: `69` unique source cards with variations + `8` standalone card-back scans + `original.png` + `TIMS_EQUIPTMENT.png`. Not `79` playable cards. |
| **`74` playable variations** *(Later Stage 9 report)* | **Accurate (`playable_definitions`)** | Total `PlayableCardDefinition` records (`64 × 1 + 5 × 2 = 74`), including `10` invalid `RARE` `CHARACTER`s and `5` multi-variation pairs. |
| **`64` valid playable cards** *(Later Stage 9 report)* | **Imprecise (Conflated Variation Count With Unique Cards)** | Matches `Collection -> IMPORTED (64)` and `Deck Builder -> IMPORTED (64)` entry count, but `3` of those `64` entries are 2nd variations (`VR MATT`, `Fishing Vicky`, `Spider mom`), so only **`61` unique source cards** enter the Collection (`59` Confirmed + `2` Partially Verified). |
| **`10` filtered-out variations** *(Later Stage 9 report)* | **Count Accurate, Earlier Root-Cause Guess Wrong** | The earlier report suspected `DARIK CHAOS` (`Random Spotify Playlist`) and `SPIDER LEV` (`Successful scan`) failed `VALID_EFFECTS` in `card_importer.ts:87-92`. Direct inspection of [`abilities.ts:374-411`](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/abilities.ts#L374-L411) disproved that guess: both use `DRAW_CARDS` and `BUFF_STAT`, which **are** in `VALID_EFFECTS`. Live inspection (`d5579239`) + in-memory reproduction proved **all `10/10` are `RARE` `CHARACTER`s rejected by `normalizeRarity('RARE') → 'SUPERVISOR'`**. |
| **`OVERNIGHT_REMAINING_WORK.md`** | **Explicitly Inherited** | Correctly noted `79/74/64/10` were carried over without re-measurement and left untouched per Overnight Section 14 exclusions. |

---

## C. Complete Card-by-Card Inventory (`84` Rows)

The complete **84-row** inventory covering every `playable_definitions` record (`Rows 1–74`) and every zero-variation `archive_records` entry (`Rows 75–84`) with all 14 Section 7 columns is stored in:
- **[STAGE9_IMPORTED_CARD_INVENTORY_APPENDIX.csv](./STAGE9_IMPORTED_CARD_INVENTORY_APPENDIX.csv)**

**Exact Arithmetic Closure Across Appendix CSV:**
- Rows `1–46, 48–60` (**`59`**): `Confirmed Playable` unique source cards (`25` observed live Nov 23–24 + `8` observed live Nov 20 [`2` unchanged, `6` modified] + `6` validated in `Random 1` + `20` statically traced via `cardBridge` / `cardCompatibilityValidator`)
- Rows `47, 61` (**`2`**): `Partially Verified` (`UNDEAD SPENCER` `POLICY` omitting `ON_DEPLOY` `Timmy Run` when hand-played in `74fce559` per `actions.ts:726`; `TIMS EQUIPTMENT copy` custom ability `CAFFINE!!!!!` unverified)
- Rows `62–64` (**`3`**): `Duplicate` (valid 2nd variations sharing source scan + title with Rows `48–50`: `VR MATT`, `Fishing Vicky`, `Spider mom`)
- Rows `65–74` (**`10`**): `Invalid / Incomplete` (all `10` `RARE` `CHARACTER`s rejected by the `normalizeRarity('RARE')` bug)
- Rows `75–84` (**`10`**): `Archived Only` (`8` back scans + `original.png` + `TIMS_EQUIPTMENT.png`)
- **Totals:** `59 + 2 + 3 = 64` live Collection/DeckBuilder/AI entries; `64 + 10 = 74` `playable_definitions`; `74 + 10 = 84` total CSV rows covering all `79` `archive_records` (`5` scans have 2 CSV rows each → `84 - 5 = 79`).

---

## D. Collection and Deck Builder Findings (Workstreams C & D)

1. **Unified Pipeline (`CardCollectionScreen.tsx:128`, `DeckBuilderScreen.tsx:165`):** Both screens call `this.bridge.getCollectionCards()` → `cardBridge.getImportedCards()` (`cardBridge.ts:123-142`), which keeps only `report.isPlayable && report.category === 'VALID_PLAYABLE'`.
2. **UI Count Equivalence (`64 === 64`):** Live browser checks (`817e37bd`, `d5579239`) verified zero mismatch between `Collection -> IMPORTED (64)` and `Deck Builder -> IMPORTED (64)`.
3. **Copy-Limit & Identity Finding (`DeckBuilderScreen.tsx:485-519`):** Deck Builder enforces the `2`-copy cap and `1`-Supervisor cap using `card.templateId || card.id` (`= playableCardId`), **not** `archiveId` or `displayName`. Consequently, both variations of `Fishing Vicky`, `Spider mom`, and `VR MATT` can enter the same deck (e.g., `VR MATT` `SUPERVISOR` + `2× VR MATT` `COMMON` = 3 copies of `VR MATT`).
4. **Latent `isActive: false` Divergence (`cardBridge.ts:134` vs `matchBridge.ts:236`):** `cardBridge.getImportedCards()` does not check `playable.isActive`, whereas `validateRosterForMatch()` rejects `!playable.isActive` at match launch. Currently `CreatePlayableCardModal.tsx:190` writes `isActive: true`, so `0` of the `64` live cards are affected today.

---

## E. AI Pool Findings (Workstream E)

- **Identical Source (`src/ui/archive/matchBridge.ts:1218`, `src/ui/archive/aiDeckBuilder.ts:181-208, 355-416`):** `LiveGameController.startMatchWithRosters()` passes `bridge.getCollectionCards({ loadArtwork: false })` directly to `aiDeckBuilder.constructDeck()`.
- `aiDeckBuilder.filterEligibleCards()` admits all `64` live imported entries (`8` Supervisors alongside Dave/Maya + `56` non-Supervisors). Zero intentional or unintentional AI-only exclusions occur among the `64`, while the same `10` buggy `RARE` `CHARACTER` definitions are absent from the AI pool.
- **Live Proof (`74fce559`):** Across AI Tiers 4–6, the AI constructed and played imported cards live (`ANTONINA MAIBORODA`, `hockeycard PAIGE`, `hockeycard BRAD`, `hockeycard Marielle`, `hockeycard tess`, `hockeycard WYATT`, `ZOELINE BONNEE FRONT`, `TAISIYA GARBARENKO`, `BROKEN GEAR`, `ANIME LIGHT METER`, `UNDEAD SPENCER`, `NOLAN RYAN`, `ADAM BOWMAN FRONT`).

---

## F. Gameplay Verification Findings (Workstream F)

- **Actual Live Gameplay Verification (`34` unique source cards observed across sessions = `33` `Confirmed Playable` + `1` `Partially Verified`):**
  - **Current Nov 23–24 Definitions (`26` cards across `74fce559` & `13aacbdf`):**
    - *Played / Deployed / Equipped (`22` `Confirmed Playable`):* `ADAM BOWMAN FRONT`, `AIDEN FRONT`, `ALEX FRONT`, `ANDREW FRONT`, `hockeycard BRAD`, `hockeycard  Marielle`, `hockeycard PAIGE`, `hockeycard ROB`, `hockeycard tess`, `hockeycard WYATT`, `MATT O FRONT`, `ROB AMBROSE AUDU FRONT`, `TRISTAN FRONT`, `ZOELINE BONNEE FRONT`, `ANIME LIGHT METER`, `BOOKING CENTER BABY FRONT`, `BROKEN GEAR`, `AUDIO DISTRUPTION`, `GRIFF FRONT`, `NOLAN RYAN`, `ANTONINA MAIBORODA`, and `TAISIYA GARBARENKO`.
    - *Authorized With Trigger Defect (`1` `Partially Verified`):* `UNDEAD SPENCER` *(Policy banner authorized Tiers 4–5 in `74fce559`, but `Timmy Run` `+2` Health failed to trigger — see defect below)*.
    - *Drawn / Queued in Live Match (`3` `Confirmed Playable`):* `NICOLE FRONT` *(drawn)*, `JON FRONT` *(drawn & queued `#BK-p1_2`)*, `KYLO FRONT` *(drawn)*.
  - **Nov 20 Live Matches (`8` `Confirmed Playable` cards):** `ELIZA FRONT` & `JAMES FRONT` *(unchanged vanilla `3/4`)*; `ALI FRONT`, `CARRARA FRONT`, `DIANA`, `JENNA DODMAN FRONT`, `DOODLE FRONT`, `LASERS FRONT` *(tested in Nov 20 matches under earlier stats/abilities before being updated Nov 20–23)*.
- **Validated in Active Legal Roster `Random 1` (`6` additional `Confirmed Playable` cards):** `ANTHONG ESTRIDGE FRONT`, `hockeycard ANTHONG`, `IZZY FRONT`, `LUCIA FRONT`, `SPENCER FRONT`, `TOBY FRONT`.
- **Statically Traced Only (`20` `Confirmed Playable` cards + `1` `Partially Verified` `TIMS EQUIPTMENT copy` + `3` `Duplicate`):** Traced through `cardCompatibilityValidator.validate()` → `convertPlayableToEngineCardDefinition()` + `92/92` bridge/deck/match tests + `81/81` collection/AI tests, not yet individually cast/deployed in a live match.
- **Confirmed Playable Breakdown (`59` total):** `25` (Nov 23–24 live) + `8` (Nov 20 live) + `6` (Deck Validated) + `20` (Static Pipeline) = **`59`** (`+ 2` Partially Verified [`UNDEAD SPENCER`, `TIMS EQUIPTMENT copy`] = `61` unique source cards).
- **Additional Gameplay Defect Identified by Code Trace (`UNDEAD SPENCER` Policy Trigger):** [`actions.ts:726-731`](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/actions.ts#L726-L731) dispatches ONLY `'ON_PLAY'` when enacting a `POLICY` from hand, whereas [`turn_manager.ts:991`](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/turn_manager.ts#L991) dispatches `'ON_DEPLOY'` when a `POLICY` resolves from the Booking Queue. Because `UNDEAD SPENCER` uses `ABILITY_CAGE_LOCKDOWN` (`Timmy Run`, `trigger: 'ON_DEPLOY'`, [`abilities.ts:300`](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/abilities.ts#L300)), hand-playing `UNDEAD SPENCER` enacts the Policy banner without triggering `+2 Health` (confirmed live in Gate 7 `74fce559`!).

---

## G. Exclusion and Data Quality Findings

1. **Smoking-Gun Bug Locking Out All `10` Imported `RARE` `CHARACTER` Definitions (`8` Unique Scans):**
   - [`CreatePlayableCardModal.tsx:167-168,193`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/CreatePlayableCardModal.tsx#L167-L193) attaches `{ isWorkStudy: true, subtype: 'WORK_STUDY' }` to every non-`SUPERVISOR` `CHARACTER` (`COMMON`, `UNCOMMON`, **`RARE`**).
   - [`cardCompatibilityValidator.ts:442`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardCompatibilityValidator.ts#L442) converts `case 'RARE': return 'SUPERVISOR';` before calling [`validateImportedCard()`](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/card_importer.ts#L372-L376), which immediately rejects `SUPERVISOR` + `WORK_STUDY` with `"Supervisor card cannot be classified as Work Study."`.
   - **Live + Executed Proof:** In `d5579239`, all `10/10` excluded cards show `title="Rarity: RARE"` in `Archive`, `Collection -> IMPORTED -> RARE` contains **`0` `CHARACTER` cards**, and reproducing a `RARE` `CHARACTER` payload in Node against `cardCompatibilityValidator.validate()` returned that exact error while an identical `UNCOMMON` `CHARACTER` returned `VALID_PLAYABLE`.
2. **`3` Valid Duplicate Variations Inflating Collection Count:** `VR MATT.png` (`9` SH `SUPERVISOR` + `10` SH `COMMON`), `Fishing Vicky.png` (`6` SH `SUPERVISOR` + `10` SH `SUPERVISOR`), and `Spider mom.png` (`7` SH `SUPERVISOR` + `5` SH `SUPERVISOR`).
3. **Unexposed Opaque ID Limitation:** `webview_browser` disallows `page.evaluate`, `window.indexedDB`, and direct `localStorage` access. Exact `archiveId`s were read from `ArchiveCardDetailModal` for all 12 key scans (plus exact `playableCardId`s from `CardInspectorModal` for the 6 duplicate-pair cards) in `d5579239`; the remaining 57 scans' internal keys are transparently labeled `arc-unexposed-id-*` / `play-unexposed-id-*` in the CSV rather than guessed.

---

## H. Evidence Appendix

- **Source Files Audited Read-Only:** `src/ui/archive/storage.ts`, `src/ui/archive/cardBridge.ts`, `src/ui/archive/cardCompatibilityValidator.ts`, `src/ui/archive/CreatePlayableCardModal.tsx`, `src/ui/archive/ArchiveCardDetailModal.tsx`, `src/ui/archive/aiDeckBuilder.ts`, `src/ui/archive/matchBridge.ts`, `src/ui/screens/CardCollectionScreen.tsx`, `src/ui/screens/DeckBuilderScreen.tsx`, `src/ui/screens/CardArchiveScreen.tsx`, `src/engine/card_importer.ts`, `src/engine/abilities.ts`, `src/engine/actions.ts`, `src/engine/turn_manager.ts`.
- **Read-Only Automated Tests & Reproduction Executed (`2026-11-24`):**
  - `node --import tsx --test src/ui/archive/tests/cardBridge.test.ts src/ui/archive/tests/deckBuilder.test.ts src/ui/archive/tests/matchIntegration.test.ts` → **`92 / 92` PASS (`32` suites, `285ms`)**
  - `node --import tsx --test src/ui/archive/tests/cardCollection.test.ts src/ui/archive/tests/ai_deck_construction.test.ts src/ui/archive/tests/stage4c_2d_ai_deck.test.ts` → **`81 / 81` PASS (`27` suites, `244ms`)**
  - In-memory `cardCompatibilityValidator.validate()` reproduction → proved `RARE` `CHARACTER` fails with `"Supervisor card cannot be classified as Work Study."`.
- **Read-Only Live Browser Inspections (`http://localhost:3000/`, `0` writes, `0` console errors):**
  - `817e37bd` (`final_step_22.png`, `final_step_30.png`) — `79` scans, `74` variations, `64` Collection/DeckBuilder `IMPORTED` enumeration, `8` saved decks.
  - `d5579239` (`final_step_48.png`) — `Collection -> IMPORTED` rarity breakdown (`8` SUPE, `6` RARE, `8` UNCO), `6` duplicate `playableCardId`s, `12` Archive `archiveId`s, and `Rarity: RARE` verification across all `10` excluded cards.

---

## I. Final Stage 9 Recommendation

**Verdict:** **`2. 64 Imported Cards Not Confirmed`**

- **Actual Unique Verified Counts Today:** **`59` Confirmed Playable** + **`2` Partially Verified** (`TIMS EQUIPTMENT copy`, `UNDEAD SPENCER`) = **`61` unique source cards** in the live Collection (`+ 3` duplicate second variations = `64` runtime entries).
- **Remaining Work Before Locking the `64`-Card Imported Baseline (Requires Separate Authorization):**
  1. Authorize fixing [`cardCompatibilityValidator.ts:442`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardCompatibilityValidator.ts#L442) (`RARE` must not map to `SUPERVISOR`) to unlock the `8` excluded unique `RARE` `CHARACTER` scans (`61 + 8 = 69` unique source cards).
  2. Have the Director prune duplicate second variations (`VR MATT`, `Fishing Vicky`, `Spider mom`, `BRAIN`, `IMPOSTER MATT`) and curate down from `69` unique source cards to the exact intentional **`64` unique imported cards**, plus inspect/test `TIMS EQUIPTMENT copy` (`CAFFINE!!!!!`) and confirm desired `POLICY` `ON_DEPLOY` dispatch behavior (`actions.ts:726` vs `turn_manager.ts:991`) for `UNDEAD SPENCER`.

---

## J. Independent Read-Only Review Record (Section 10)

- **Reviewer:** `stage9-reconcile-qa` (`Gemini 4 Hydrogen (Medium)`, independent worker that did not author Workstream A/this reconciliation; strictly read-only: `0` files created/edited/deleted, `0` DB writes, `0` Git commands).
- **Initial Review Verdict (`2026-11-24`, Board `#67`):** **`ACCEPT WITH CORRECTIONS`**
  - **Criteria 1, 2, 3, 4, 5, 7, 8 — `PASS`:** Independently verified exact source lines (`CreatePlayableCardModal.tsx`, `cardCompatibilityValidator.ts:442`, `card_importer.ts:87-92,372-376`, `abilities.ts:374-411`, `CardCollectionScreen.tsx:128`, `DeckBuilderScreen.tsx:165,485`, `matchBridge.ts:236,1218`, `aiDeckBuilder.ts:181-208,355-416`), independently reproduced `cardCompatibilityValidator.validate()` rejecting `RARE` `CHARACTER`s with `"Supervisor card cannot be classified as Work Study."`, and verified `84`-row CSV arithmetic closure (`79` `archive_records`, `74` `playable_definitions`, `64` `Present`, `3` `Duplicate`, `10` `Invalid / Incomplete`, `10` `Archived Only`).
  - **Criterion 6 Challenge — Row 47 (`UNDEAD SPENCER`) Correction:** Challenged classifying Row 47 `UNDEAD SPENCER` as `Confirmed Playable` (`60`), citing `abilities.ts:297-307` (`ABILITY_CAGE_LOCKDOWN` / `Timmy Run`, `trigger: 'ON_DEPLOY'`), `actions.ts:726` (hand-played `POLICY` omits `ON_DEPLOY`), `turn_manager.ts:991` (queue-resolved `POLICY` dispatches `ON_DEPLOY`), and Gate 7 live evidence (`74fce559`) where `Timmy Run` `+2` Health failed to trigger when played from hand.
- **Remediation Applied & Final Acceptance (`2026-11-24`, Board `#69`):** Reclassified Row 47 (`UNDEAD SPENCER`) in both [STAGE9_IMPORTED_CARD_INVENTORY_APPENDIX.csv](./STAGE9_IMPORTED_CARD_INVENTORY_APPENDIX.csv) and this report to **`Partially Verified`** (`59` Confirmed Playable + `2` Partially Verified = `61` unique source cards; `+ 3` Duplicates = `64` runtime entries). `stage9-reconcile-qa` independently re-verified the updated files and returned a final verdict of **`ACCEPT`**.

