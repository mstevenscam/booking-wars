# BOOKING WARS — STAGE 9 IMPORTED VARIATION GROUP & CARD IDENTITY ANALYSIS

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Mode:** Strictly Read-Only Investigation (Zero Code, Card, Database, Artwork, or Git Changes)  
**Date:** 2026-11-24  
**Authoritative Baseline:** [`STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md`](./STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md) (`ACCEPT`)

---

## 1. Material Contradiction Corrected From Task Table

Before analyzing the five groups individually, our forensic browser evidence ([`STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md`](./STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md) & `d5579239` `final_step_48.png`) caught **one factual error** in Section 5's summary table:
- The prompt table described `BRAIN` as *"Two RARE Character variations"*.
- **Verified Live Data:** `BRAIN_FRONT.png` (`arc-brain-front-7442ee57a037d547`) actually contains **one `UNCOMMON` active valid variation** (`3` SH `3/4` `Snow Day`, green diamond `Rarity: UNCOMMON`, currently `Confirmed Playable` in Collection and Deck Builder) and **one `RARE` blocked variation** (`6` SH `4/5` `Snow Day`, blue diamond `Rarity: RARE`, blocked by the `normalizeRarity('RARE')` validator bug).
- Only `IMPOSTER MATT` (`IMPOSTER MATT.png`) has two blocked `RARE` Character variations.

---

## 2. Detailed Investigation of All Five Multi-Variation Source Groups (12-Point Matrix)

### Group 1 — `VR MATT` (`VR MATT.png` / `arc-vr-matt-1b54d846ebe608e5`)
| Criterion | Verified Finding |
| :--- | :--- |
| **1. Distinct playable variations?** | **Yes** — two distinct `PlayableCardDefinition` rows sharing the same `archiveId` (`arc-vr-matt-1b54d846ebe608e5`). |
| **2. Different card IDs?** | **Yes** — Var 1: `play-1795456290785-5s55u`; Var 2: `play-1795460211769-7byjd`. |
| **3. Identical or different names?** | **Identical `displayName`:** both display **`VR MATT`** in Collection, Deck Builder, and Archive (`variationName`: `'Standard Roster'`). |
| **4. Do stats/cost differ?** | **Yes** — Var 1: `9` Shift, `5` Attack / `4` Health; Var 2: `10` Shift, `6` Attack / `6` Health. |
| **5. Do type, rarity, or classification differ?** | **Rarity, Department, and Subtype differ** — Var 1: `CHARACTER`, `SUPERVISOR` (`isWorkStudy: false`), UI Dept `Tech` (`ADMIN`); Var 2: `CHARACTER`, `COMMON` (`WORK_STUDY`), UI Dept `Student` (`TECH`). |
| **6. Do abilities differ?** | **No** — both use **`Boss Dirt`** (`ABILITY_EXPOSÉ_REPORT`: `ON_DEPLOY`, `ENEMY_SUPERVISOR`, deal `2` damage). |
| **7. Artwork shared or distinct?** | **Shared 100%** — both acquire the exact same `FRONT` image blob via `arc-vr-matt-1b54d846ebe608e5` (`VR MATT.png`). |
| **8. Separate entries in Collection?** | **Yes** — both appear separately under `Collection -> IMPORTED` (`64` entries = `61` unique source cards + `3` 2nd variations). |
| **9. Can both be placed in the same deck?** | **Yes (Bypasses 2-Copy Intent)** — because `DeckBuilderScreen.tsx:485-519` keys limits by `card.templateId || card.id` (`playableCardId`), a player can run `1×` Var 1 (`SUPERVISOR`) + `2×` Var 2 (`COMMON`) = **`3` copies of `VR MATT`** in one 30-card deck! |
| **10. Can both enter AI deck pool?** | **Yes** — `aiDeckBuilder.ts` deduplicates by `card.templateId || card.id`. Var 1 enters the AI Supervisor pool while Var 2 enters the AI non-Supervisor pool, so an AI deck can also contain `1×` Sup + `2×` Common = `3` copies of `VR MATT`. |
| **11. Legitimate gameplay purpose?** | **Minimal** — both use the exact same `Boss Dirt` (`2` damage to enemy Supervisor) ability at hyper-expensive `9` vs `10` Shift costs (`5/4` vs `6/6`). Keeping both adds identity confusion (two identical-looking `VR MATT` cards) rather than distinct strategic mechanics. |
| **12. Variation relationship documented in UI?** | **Only inside Archive Detail Modal (`ArchiveCardDetailModal.tsx:490`)** where both sit under `Linked Playable Digital Cards (2)`. Neither `Collection` nor `Deck Builder` indicates which `VR MATT` is Var 1 vs Var 2 without clicking Inspect, and both display identical `'Standard Roster'` labels. |

---

### Group 2 — `Fishing Vicky` (`Fishing Vicky.png` / `arc-fishing-vicky-89aa57b27cba2dc4`)
| Criterion | Verified Finding |
| :--- | :--- |
| **1. Distinct playable variations?** | **Yes** — two distinct `PlayableCardDefinition` records on `arc-fishing-vicky-89aa57b27cba2dc4`. |
| **2. Different card IDs?** | **Yes** — Var 1: `play-1795456325299-bxams`; Var 2: `play-1795460248386-0s8k6`. |
| **3. Identical or different names?** | **Identical `displayName`:** both display **`Fishing Vicky`** (`variationName`: `'Standard Roster'`). |
| **4. Do stats/cost differ?** | **Yes** — Var 1: `6` Shift, `6` Attack / `6` Health; Var 2: `10` Shift, `10` Attack / `5` Health. |
| **5. Do type, rarity, or classification differ?** | **No** — both are `CHARACTER`, `SUPERVISOR`, UI Dept `Tech` (`ADMIN`), subtype `SUPERVISOR`. |
| **6. Do abilities differ?** | **Yes** — Var 1: **`Staging Order 1`** (`Front Desk Guard`); Var 2: **`Troubleshooting`** (`START_OF_SHIFT`, `RANDOM_FRIENDLY_CHARACTER`, `+1/+1` `PERMANENT`). |
| **7. Artwork shared or distinct?** | **Shared 100%** — both pull the identical `Fishing Vicky.png` blob. |
| **8. Separate entries in Collection?** | **Yes** — both appear separately under `Collection -> IMPORTED -> SUPE`. |
| **9. Can both be placed in the same deck?** | **Blocked by Supervisor Rule** — `DeckBuilderScreen.tsx:502-512` enforces a strict maximum of **1 Supervisor total** across the entire 30-card deck, so Var 1 and Var 2 cannot coexist in one deck. |
| **10. Can both enter AI deck pool?** | **Yes (Both in AI Supervisor Pool)** — `aiDeckBuilder.ts:207` selects 1 Supervisor from all eligible Supervisors, giving `Fishing Vicky` **2× selection weight** (`2` of `10` total Supervisors if legacy 22 Official kept, or `2` of `8` imported Supervisors!). |
| **11. Legitimate gameplay purpose?** | **Moderate mechanic difference, redundant identity** — `6`-cost `6/6` `Front Desk Guard` vs `10`-cost `10/5` `Troubleshooting`, but having two identical-name/identical-art `Fishing Vicky` Supervisors doubles her AI selection weight and inflates the `64`-card target. |
| **12. Variation relationship documented in UI?** | **Archive modal only** (`Linked Playable Digital Cards (2)`); both carry `'Standard Roster'` with no distinction badge in Collection or Deck Builder. |

---

### Group 3 — `Spider mom` (`Spider mom.png` / `arc-spider-mom-db5c5d92128069ab`)
| Criterion | Verified Finding |
| :--- | :--- |
| **1. Distinct playable variations?** | **Yes** — two distinct `PlayableCardDefinition` records on `arc-spider-mom-db5c5d92128069ab`. |
| **2. Different card IDs?** | **Yes** — Var 1: `play-1795456347873-6uoaa`; Var 2: `play-1795460290939-43ldt`. |
| **3. Identical or different names?** | **Identical `displayName`:** both display **`Spider mom`** (`variationName`: `'Standard Roster'`). |
| **4. Do stats/cost differ?** | **Yes** — Var 1: `7` Shift, `2` Attack / `6` Health; Var 2: `5` Shift, `4` Attack / `5` Health. |
| **5. Do type, rarity, or classification differ?** | **Department differs; Type/Rarity identical** — both `CHARACTER` `SUPERVISOR`; Var 1 is UI `Tech` (`ADMIN`), Var 2 is UI `Student` (`TECH`). |
| **6. Do abilities differ?** | **Yes** — Var 1: **`Gaffer Tape Patch`** (`ON_DEPLOY` Heal `3` friendly); Var 2: **`Graduating`** (`ON_CLOCK_OUT` random friendly `+1/+2` `PERMANENT`). |
| **7. Artwork shared or distinct?** | **Shared 100%** — identical `Spider mom.png` blob. |
| **8. Separate entries in Collection?** | **Yes** — both appear separately under `Collection -> IMPORTED -> SUPE`. |
| **9. Can both be placed in the same deck?** | **Blocked by Supervisor Rule** (`DeckBuilderScreen.tsx:502-512` max 1 Supervisor total per deck). |
| **10. Can both enter AI deck pool?** | **Yes (Both in AI Supervisor Pool)** — gives `Spider mom` **2× Supervisor selection weight** in `aiDeckBuilder.ts:207`. |
| **11. Legitimate gameplay purpose?** | **Moderate mechanic difference, redundant identity** — `5`-cost `4/5` (`Graduating`) is cleaner and better statted than `7`-cost `2/6` (`Gaffer Tape Patch`), while two identical-art Supervisors inflate the collection and AI pool. |
| **12. Variation relationship documented in UI?** | **Archive modal only** (`Linked Playable Digital Cards (2)`); both carry `'Standard Roster'`. |

---

### Group 4 — `BRAIN` (`BRAIN_FRONT.png` / `arc-brain-front-7442ee57a037d547`)
| Criterion | Verified Finding |
| :--- | :--- |
| **1. Distinct playable variations?** | **Yes** — Var 1 (`RARE`, currently **blocked**) and Var 2 (`UNCOMMON`, currently **active**). |
| **2. Different card IDs?** | **Yes** — distinct `play-*` IDs (`play-unexposed-id-60` active; `play-excluded-1` blocked). |
| **3. Identical or different names?** | **Identical `displayName`:** both are named **`BRAIN`** (`variationName`: `'Standard Roster'`). |
| **4. Do stats/cost differ?** | **Yes** — Var 1 (Blocked `RARE`): `6` Shift, `4` Attack / `5` Health; Var 2 (Active `UNCOMMON`): `3` Shift, `3` Attack / `4` Health. |
| **5. Do type, rarity, or classification differ?** | **Rarity differs** — both `CHARACTER` `WORK_STUDY` in `FACILITIES` (`Anti Workstudy`); Var 1 is **`RARE`** (blocked), Var 2 is **`UNCOMMON`** (active). |
| **6. Do abilities differ?** | **No** — both use **`Snow Day`** (`ABILITY_SNOW_DAY`: `ON_PLAY`, `ANY_ENEMY_CHARACTER`, bounce to hand). |
| **7. Artwork shared or distinct?** | **Shared 100%** — identical `BRAIN_FRONT.png` (`2 SIDES`, back `BRIAN_BACK.png`). |
| **8. Separate entries in Collection?** | **Currently 1 entry (`UNCOMMON` Var 2 only).** *(Static prediction post-RARE-fix: BOTH would appear separately in Collection as two `BRAIN` cards!)* |
| **9. Can both be placed in the same deck?** | **Currently No (Var 1 blocked).** *(Static prediction post-RARE-fix: **YES — up to `2×` Var 1 + `2×` Var 2 = `4` copies of `BRAIN` (`Snow Day`)** in a single deck, directly bypassing the 2-copy limit!)* |
| **10. Can both enter AI deck pool?** | **Currently Var 2 only.** *(Static prediction post-RARE-fix: **BOTH** enter the AI non-Supervisor pool, allowing AI decks to contain up to `4` `BRAIN` bounce units!)* |
| **11. Legitimate gameplay purpose?** | **None for keeping both** — exact same character, exact same art, exact same `Snow Day` bounce ability; `3` SH `3/4` (`UNCOMMON`) is strictly better-tuned than `6` SH `4/5` (`RARE`), making Var 1 an obsolete early draft. |
| **12. Variation relationship documented in UI?** | **Archive modal only** (`Linked Playable Digital Cards (2)`). |

---

### Group 5 — `IMPOSTER MATT` (`IMPOSTER MATT.png` / `arc-imposter-matt-a0b8e53bbe28d52a`)
| Criterion | Verified Finding |
| :--- | :--- |
| **1. Distinct playable variations?** | **Yes** — two distinct `PlayableCardDefinition` rows, **BOTH currently blocked**. |
| **2. Different card IDs?** | **Yes** — distinct `play-*` IDs (`play-excluded-8`, `play-excluded-9`). |
| **3. Identical or different names?** | **Identical `displayName`:** both are named **`IMPOSTER MATT`** (`variationName`: `'Standard Roster'`). |
| **4. Do stats/cost differ?** | **Yes** — Var 1: `3` Shift, `3` Attack / `4` Health; Var 2: `6` Shift, `2` Attack / `6` Health. |
| **5. Do type, rarity, or classification differ?** | **Department differs; Type/Rarity identical** — both `CHARACTER` `RARE` (`WORK_STUDY`); Var 1 is `FACILITIES` (`Anti Workstudy`), Var 2 is UI `1/1` (`CHAOS`, Archive shows `BOOKING`). |
| **6. Do abilities differ?** | **Yes** — Var 1: **`Snow Day`** (`ON_PLAY` bounce enemy minion); Var 2: **`Timbits`** (`END_OF_TURN` give 1 Work Study `+1` Attack). |
| **7. Artwork shared or distinct?** | **Shared 100%** — identical `IMPOSTER MATT.png`. |
| **8. Separate entries in Collection?** | **Currently 0 entries (both blocked).** *(Static prediction post-RARE-fix: BOTH appear separately in Collection as two `IMPOSTER MATT` cards!)* |
| **9. Can both be placed in the same deck?** | **Currently No (both blocked).** *(Static prediction post-RARE-fix: **YES — `2×` Var 1 + `2×` Var 2 = `4` copies of `IMPOSTER MATT`** in one deck!)* |
| **10. Can both enter AI deck pool?** | **Currently No (both blocked).** *(Static prediction post-RARE-fix: **BOTH** enter the AI non-Supervisor pool, up to `4` copies!)* |
| **11. Legitimate gameplay purpose?** | **Unfinished draft pair** — two uncurated competing `RARE` designs on one image scan; keeping both violates unique identity, whereas keeping 0 (Scenario B) or at most 1 (Scenario C) resolves the conflict cleanly. |
| **12. Variation relationship documented in UI?** | **Archive modal only** (`Linked Playable Digital Cards (2)`). |

---

## 3. Verification of Other Same-Person / Multi-Scan Cards (Confirmed Separate Source Scans)

To ensure **zero other duplicate `archiveId` groups exist**, we verified every pair of cards that share a person's first name or surname across all `79` `archive_records`:

| Cards Sharing Theme / Person Name | Distinct `archive_records` Scans? | Conclusion |
| :--- | :---: | :--- |
| **`CARRARA FRONT.jpg`** vs **`STERN CARRARA FRONT.jpg`** | **Yes (`2` distinct physical scans)** | Separate original cards with different artwork and designs (Work Study vs `Cap Stone Order`). |
| **`DYLAN FRONT.jpg`** vs **`DYLAN WRAY FRONT.jpg`** | **Yes (`2` distinct physical scans)** | Separate scans (only `DYLAN` first name overlaps; candidates for optional curation). |
| **`ROB FRONT.jpg`** vs **`ROB AMBROSE-AUDU FRONT.jpg`** vs **`hockeycard_ROB.png`** | **Yes (`3` distinct physical scans)** | Three physically separate scans (`ROB FRONT` is a candidate for curation pruning due to `ROB` redundancy, NOT a duplicate database record). |
| **`ANTHONG ESTRIDGE FRONT.jpg`** vs **`hockeycard_ANTHONG.png`** | **Yes (`2` distinct physical scans)** | Distinct card series & scans (Standard portrait vs Hockey Card series). |
| **`SPENCER FRONT.png`** vs **`UNDEAD SPENCER FRONT.png`** | **Yes (`2` distinct physical scans)** | Distinct characters/cards (Living Spencer vs Undead Spencer). |
| **`TOBY_FRONT.png`** vs **`TOBIAS FRONT.jpg`** | **Yes (`2` distinct physical scans)** | Distinct scans and card types (`Equipment` vs `Supervisor`). |
| **`MATT O FRONT.jpg`** vs **`VR MATT.png`** vs **`IMPOSTER MATT.png`** | **Yes (`3` distinct physical scans)** | Three distinct physical cards (`VR MATT` and `IMPOSTER MATT` each have internal 2-var splits, while `MATT O FRONT` is a 1-var card). |
| **`TIMS_EQUIPTMENT.png`** (`14.7 MB`, `0` vars) vs **`TIMS_EQUIPTMENT copy.png`** (`1016 KB`, `1` var) | **Duplicate scan file** | Only `1` playable definition exists (on `copy.png`), so it has `Variation_Count = 1`. |

**Confirmed:** ONLY the **5** source scans (`VR MATT.png`, `Fishing Vicky.png`, `Spider mom.png`, `BRAIN_FRONT.png`, `IMPOSTER MATT.png`) have `> 1` `PlayableCardDefinition`.

---

## 4. Card Identity & Two-Copy Rule Code Trace (Section 6)

### 4.1 Role of Every Identifier in Production Source

| Subsystem | Identifier Used | Exact Code Evidence | Behaviour & Consequence |
| :--- | :--- | :--- | :--- |
| **Artwork Linking & Ref-Count Leases** | `playable.archiveId` | [`cardBridge.ts:223-231`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardBridge.ts#L223-L231), [`CardCollectionScreen.tsx:140-158`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/CardCollectionScreen.tsx#L140-L158) | Resolves `blob:` URLs from `archive_binaries`/`derived_thumbnails`. Never checked for uniqueness or deck limits. |
| **Runtime Collection Deduplication** | `playable.playableCardId` | [`cardBridge.ts:126-135`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardBridge.ts#L126-L135) | `seenIds.has(playable.playableCardId)` deduplicates identical `playableCardId`s ONLY. Two variations with different `play-*` IDs both enter `Collection` and `Deck Builder`. |
| **`GameViewCard` Identity Fields** | `card.id = card.templateId = playable.playableCardId` | [`cardBridge.ts:251-252`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardBridge.ts#L251-L252) | Collapses instance-template identity onto `playableCardId`, **not** `archiveId` or `displayName`. |
| **Deck Builder 2-Copy & 1-Supervisor Rules** | `card.templateId \|\| card.id` (`= playableCardId`) | [`DeckBuilderScreen.tsx:485-519`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/DeckBuilderScreen.tsx#L485-L519) | Enforces `max 2` per `playableCardId` and `max 1` `rarity === 'SUPERVISOR'` across deck. Allows `1×` Sup + `2×` Com `VR MATT` (`3` total) and post-fix `2× + 2× = 4` copies of `BRAIN` or `IMPOSTER MATT`! |
| **Saved Deck Serialization & Reload** | `SavedDeckCardEntry.cardId` (`= playableCardId`) | [`savedDeckService.ts:381-415`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/savedDeckService.ts#L381-L415) | Matches `entry.cardId` against `card.templateId` / `card.id`. Missing entries are preserved cleanly in JSON and flagged as missing references rather than deleting decks. |
| **AI Deck Construction Pool & Copy Cap** | `card.templateId \|\| card.id` (`= playableCardId`) | [`aiDeckBuilder.ts:364-378, 529-535, 569-574, 616-620`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiDeckBuilder.ts#L364-L378) | Deduplicates catalog and caps copies strictly by `playableCardId`. Duplicates inflate AI selection probability (`2×` Supervisors for Vicky/Spider Mom; up to `4` non-Supervisors for BRAIN/Imposter Matt post-fix). |
| **Match Roster Validation** | `playable.playableCardId` | [`matchBridge.ts:184, 193-205, 225-249`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/matchBridge.ts#L184-L205) | Counts `cardCounts[cardId]` (`max 2` per `playableCardId`), checks `!playable.isActive`, and requires valid lookup in `playable_definitions`. |
| **Engine `CardDefinition` & `CardInstance`** | `CardDefinition.id = playable.playableCardId` | [`cardCompatibilityValidator.ts:359`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardCompatibilityValidator.ts#L359) | Becomes `CardInstance.cardDefId` inside pure `src/engine/` matches. |

### 4.2 Evaluation of Identity Options (Requires Director Approval — NOT Chosen/Implemented Yet)

| Option | Rule Definition | Pros & Compatibility | Cons & Data/Gameplay Risks |
| :--- | :--- | :--- | :--- |
| **Option A — Per Individual Variation (`playableCardId` current behaviour)** | Two variations with different `play-*` IDs count as completely unrelated cards for Collection (`64`) and 2-copy deck limits. | Zero code changes; zero saved-deck migration needed. | Breaks the `64` unique source-card ceiling; allows **`3` copies of `VR MATT`** (`1×` Sup + `2×` Com) and post-fix **`4` copies of `BRAIN` / `IMPOSTER MATT`**; doubles AI Supervisor weight on `Fishing Vicky` & `Spider mom`. |
| **Option B — Group Copy Limit by Source Identity (`archiveId` / normalized identity) While Keeping Multi-Variations Active** | Both variations remain in Collection, but `DeckBuilderScreen`, `savedDeckService`, `matchBridge`, and `aiDeckBuilder` share a copy cap (`max 2` total, and `Supervisor` + `Character` share identity or capped to 2 combined) across all `playableCardId`s sharing the same `archiveId`. | Stops `4`-copy deck bypasses without deleting existing `playable_definitions`. | **Complex cross-layer engineering risk:** touches `DeckBuilderScreen`, `savedDeckService`, `matchBridge`, AND `aiDeckBuilder` (`GameViewCard` does not even carry `archiveId` today!); existing Collection total (`64`) would still double-count variations unless collapsed; could unexpectedly invalidate existing saved decks or allow hybrid `1× Sup + 1× Com` splits of unclear design intent. |
| **Option C *(RECOMMENDED)* — One Active Canonical Playable Card Per Unique Source Card (`archiveId`), Soft-Deactivating/Pruning Extra Variations (`playableCardId` Preserved)** | Curate each of the `64` unique imported source cards down to **1 canonical active `PlayableCardDefinition`** (moving duplicate variations out of active Collection via `isActive: false` or user-approved archival once `cardBridge.getImportedCards` respects `isActive`), while keeping `playableCardId` as the runtime key alongside Official Set 1. | **Cleanest, safest, and 100% consistent with `64 Imported + 36 Official = 100`:** eliminates multi-variation deck bypasses, removes AI Supervisor 2× weighting, needs zero changes to `DeckBuilderScreen` or `src/engine/`, and gives **0 breakage to active deck `Random 1`** (`Random 1` contains ZERO multi-variation cards!). | Any historical saved deck referencing a retired variation's `play-*` ID would report a missing card in `savedDeckService.resolveDeck()` unless safeguarded (`isActive` archive flag + clear migration prompt). Minor existing gap: `cardBridge.ts:134` must honor `isActive !== false` (already enforced by `matchBridge.ts:236` and `aiDeckBuilder.ts:381`) if `isActive: false` is used to hide pruned variations cleanly without deleting IndexedDB data. |

### 4.3 Specific Questions Answered (Section 6)
1. **Should two different variations count as one card identity?** **Yes** — physically they come from the exact same physical card scan and person/item identity, so counting them as two separate cards violates both the `64`-card unique budget and the 2-copy tournament limit.
2. **Should different rarity versions count toward the same copy limit?** **Yes** — if both variations existed in Collection (`VR MATT` Sup + Com, or `BRAIN` Rare + Uncommon), allowing them in one deck gives `3–4` copies of the same card face/ability; under Recommended **Option C**, only 1 canonical rarity version enters the active 64-card Collection, preventing the conflict entirely.
3. **Should Supervisor and Character versions of one source scan (`VR MATT`) share one identity?** **Yes** for unique source counting (`VR MATT` = 1 physical card); under Option C, choosing whether `VR MATT` is a `SUPERVISOR` (Var 1) **or** a standard `WORK_STUDY` (Var 2) eliminates any split-rarity `1× Sup + 2× Com` deck bypass.
4. **Could saved decks become invalid if identity rules change later?** **Yes** — **except active deck `Random 1`**, which uses **0** of the 5 multi-variation duplicates and uses none of the 5 Scenario B exclusions (`TIMS EQUIPTMENT copy`, `IMPOSTER MATT`, `ROB FRONT`, `Cebastian Roberts FRONT`, `DYLAN FRONT`). Older Nov 20 test decks (`Audit Fresh Deck *`, `Closure Lifecycle Deck *`) already carry `9–18` stale missing references from the user's Nov 20–23 re-creations. Adding a non-destructive pre-prune check against `savedDeckService.getAllDecks()` guarantees user awareness before retiring any variation ID.
5. **Could duplicate limits be bypassed in `aiDeckBuilder`?** **Yes, under Option A** (`aiDeckBuilder` keys solely by `card.templateId || card.id`, confirmed at `aiDeckBuilder.ts:529-620`). Option B would require modifying `aiDeckBuilder.ts`, whereas Option C prevents AI bypass automatically with zero `aiDeckBuilder` rule changes.
6. **Can Option C coexist with existing 30-card deck rules (`30` cards, `1` Sup, max `2` copies, `>= 15` non-Sup unique)?** **Yes, 100%.** After curation under Scenario B/C (`64` Imported + `36` Set 1 = `100` unique cards), the pool retains plenty of unique Supervisors and well over `90` unique non-Supervisors.
