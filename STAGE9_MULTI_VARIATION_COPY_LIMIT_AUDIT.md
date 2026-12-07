# BOOKING WARS — STAGE 9: MULTI-VARIATION COPY-LIMIT INTEGRITY AUDIT

**Task Type:** Strictly Read-Only Forensic Investigation  
**Date:** November 24, 2026  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Implementation Status:** Audit & Architecture Recommendation Only (**ZERO source, test, asset, or persistence changes made**)  

---

## A. Executive Summary

### Can alternate variations bypass the two-copy limit?
**Yes — unequivocally YES across every user-facing, deck-validation, match-launch, AI, and core-engine enforcement layer.**

By design in the current pipeline, a source historical card's linking identifier (`archiveId`, stored on `PlayableCardDefinition`) is **never** propagated into `GameViewCard`, `CardDefinition`, `SavedDeckCardEntry`, `DeckBuilderScreen`, `SavedDeckService`, `validateRosterForMatch`, `engine/state.ts:validateDeck`, or `AIDeckConstructionService`. Instead, every single layer identifies a card exclusively by its variation-level **`playableCardId`** (assigned as `card.id`, `card.templateId`, and `CardDefinition.id`). Because two variations of the same source card hold distinct `playableCardId` strings:

1. **Non-Supervisor Multi-Variation Bypass (`BRAIN`, `IMPOSTER MATT`):** A legal 30-card tournament deck can include **`2` copies of Variation 1 + `2` copies of Variation 2 = `4` copies of the same physical card identity**, and passes `DeckBuilderScreen`, `SavedDeckService.resolveDeck()`, `validateRosterForMatch()`, and `engine/state.ts:validateDeck()` cleanly with zero warnings or errors.
2. **Mixed Supervisor + Work Study Bypass (`VR MATT`, and hypothetically `Spider mom`):** Because only `1` Supervisor is allowed per deck (`isSupervisorCard()` check), two *Supervisor* variations of the same card (`Fishing Vicky`, actual `Spider mom`) cannot coexist in the same deck. However, when one variation is a `SUPERVISOR` and the other variation is a non-Supervisor Work Study (`VR MATT` Variation 1 + Variation 2), every layer accepts **`1` Supervisor + `2` Work Study copies = `3` copies of the same card character/identity** (`1x VR MATT` Supervisor + `2x VR MATT` Work Study).
3. **Important Live Data Discrepancy Discovered on `Spider mom`:** Contrary to the earlier inventory expectation that `Spider mom` Variation 2 (`play-1795460290939-43ldt`) is a Work Study TECH `5` SH `4/5` card, **live `BookingWarsArchiveDB` stores `Spider mom` Variation 2 with `rarity: 'SUPERVISOR'`** (TECH `5` SH `4/5`, `Graduating`), meaning *both* stored `Spider mom` variations currently share the `SUPERVISOR` one-per-deck rule in production, though both remain selectable as different Supervisor entries in Deck Builder and AI selection.
4. **AI Deck Over-Copying & `2x` Weighting Bias:** Across `600` simulated 30-card AI decks (matching the live `96`-card collection profile), `AIDeckConstructionService` exceeded `2` combined copies of the same source card in `26 / 600` decks for `BRAIN` (including `20` four-copy decks, spiking to `13 / 100` decks at `THESIS_DEFENCE`), `19 / 600` decks for `IMPOSTER MATT` (`10` four-copy decks), and `3 / 600` decks combining `VR MATT` Supervisor + `VR MATT` Work Study. Furthermore, AI Supervisor selection overweights 2-variation Supervisors (`Fishing Vicky` picked `120 / 600` [20.0%] and `Spider mom` picked `126 / 600` [21.0%] vs. single-variation Supervisors such as `maya_warden` at `72 / 600` [12.0%] and `vr_matt` effectively halved on non-matching departments).
5. **Secondary Duplicate-Row Same-ID Gap:** `SavedDeckService.resolveDeck()` and `validateRosterForMatch()` iterate `deck.cards` row-by-row rather than summing identical `cardId` entries for the 2-copy limit — allowing malformed `[ { cardId: X, quantity: 2 }, { cardId: X, quantity: 2 } ]` rosters through UI/bridge validation until `engine/state.ts:validateDeck()` finally rejects `4` copies at engine initialization.

---

## B. Actual Identity Model Across All Subsystems

The table below traces the exact identity keys and copy-limit logic found in production code across all 8 required pathways (plus Main Menu / Engine State Initialization):

| Subsystem | Source Location | Primary Identity Key Used | `archiveId` / `sourceCardId` Present? | Enforcement Behavior & Identity Scope |
| :--- | :--- | :--- | :--- | :--- |
| **0. IndexedDB Schema (`ArchiveStorage`)** | [src/ui/archive/types.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/types.ts#L136-L163), [src/ui/archive/storage.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/storage.ts#L149) | `playableCardId` (PK), `archiveId` (non-unique index), `variationName` | **`archiveId` stored**; no `sourceCardId` field | Stores multiple `PlayableCardDefinition` rows linked to one `HistoricalCardArchive.archiveId`. |
| **1. Card Collection & Catalog (`CardBridge`, `CardCollectionScreen`)** | [src/ui/archive/cardBridge.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardBridge.ts#L123-L286), [src/ui/screens/CardCollectionScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/CardCollectionScreen.tsx#L54-L107) | `playableCardId` mapped into `GameViewCard.id` and `GameViewCard.templateId` | **Dropped from `GameViewCard`** (stored only in private `CardBridge.cardArchiveMap` for artwork lookup) | `getImportedCards()` deduplicates strictly on `seenIds.add(playable.playableCardId)` (`L126-L135`). No grouping, dedupe, or count tracking by `archiveId`. |
| **2. Deck Builder (`DeckBuilderScreen`)** | [src/ui/screens/DeckBuilderScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/DeckBuilderScreen.tsx#L308-L316,L485-L526,L709-L731) | `cardKey = card.templateId || card.id` (`deck: { [cardId: string]: number }`) | **Absent** | `addCardToDeck` checks `currentCount = deck[cardKey] || 0` against `maxCopies = isSupervisor ? 1 : 2`. `Supervisor` uniqueness scans `Object.entries(deck)` via `isSupervisorCard()`, blocking two Supervisors across variations, but **not** non-Supervisor variations sharing an `archiveId`. |
| **3. Deck Validation (`SavedDeckService.resolveDeck`)** | [src/ui/archive/savedDeckService.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/savedDeckService.ts#L378-L450) | `entry.cardId` matched against `card.templateId` / `card.id` | **Absent** | `L400`: Checks `if (entry.quantity > 2)` **per row** — neither sums across sibling `archiveId` variations nor sums repeated identical `entry.cardId` rows. `supervisorCount` sums across all resolved Supervisor rows. |
| **4. Saved Deck Creation (`SavedDeckService.saveDeck`)** | [src/ui/archive/savedDeckService.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/savedDeckService.ts#L263-L332) | `cardId` string (`SavedDeckCardEntry`) | **Absent** | Clamps `qty = Math.max(1, Math.min(2, ...))` per array entry (`L276`) or per map key (`L283`). Persists array `SavedDeck.cards` by `playableCardId` only. |
| **5. Saved Deck Loading (`SavedDeckService.readPayload`, `DeckBuilderScreen`)** | [src/ui/archive/savedDeckService.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/savedDeckService.ts#L531-L553), [src/ui/screens/DeckBuilderScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/DeckBuilderScreen.tsx#L308-L316) | `c.cardId` (`SavedDeckCardEntry`) | **Absent** | Clamps `qty` `[1..2]` per entry on load; `DeckBuilderScreen` populates `initialMap[entry.cardId] = entry.quantity` (does not sum duplicate keys). |
| **6. Match Preparation & Launch (`validateRosterForMatch`, `startMatchWithRosters`, `CardCompatibilityValidator`)** | [src/ui/archive/matchBridge.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/matchBridge.ts#L154-L296,L1188-L1290), [src/ui/archive/cardCompatibilityValidator.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardCompatibilityValidator.ts#L270-L390) | `cardId = entry.cardId.trim()` (`cardCounts[cardId]`), `playableCardId -> CardDefinition.id` | `playable.archiveId` loaded inside `validateRosterForMatch`, **never keyed for copy limits** and **dropped** before `CardDefinition` construction | `L205` checks `if (quantity > 2)` per entry row despite computing `cardCounts[cardId]` (`cardCounts` is never checked!). `CardCompatibilityValidator` emits `engineCardDefinition.id = card.playableCardId` with no `archiveId`/`sourceCardId`. `MainMenuScreen.tsx:81-99` passes `selectedDeckId` directly to `startMatchWithRosters`. |
| **7. Engine Deck Validation (`engine/state.ts:validateDeck`)** | [src/engine/state.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/state.ts#L393-L421) | `card.id` (`CardDefinition.id`, which equals `playableCardId`) | **Absent** (`CardDefinition` has no `sourceCardId` or `archiveId`) | Sums `cardCounts[card.id]++` across all 30 expanded cards and rejects `count > 2`. Rejects duplicate same-ID entries (`4x play-A`) cleanly, but treats distinct `playableCardId` variations (`2x play-A + 2x play-B`) as completely unrelated cards. |
| **8. AI Deck Construction (`AIDeckConstructionService`)** | [src/ui/archive/aiDeckBuilder.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiDeckBuilder.ts#L182-L863) | `cardId = card.templateId || card.id` (`seenIds`, `selected: Map<string, number>`) | **Absent** | `filterEligibleCards()` deduplicates only by `card.templateId || card.id` (`L376-L379`). Every difficulty filler (`L461-L852`) caps `selected.get(id) <= 2` per variation ID, allowing both non-Supervisor variations (`4` combined) or a `SUPERVISOR` + sibling `WORK_STUDY` (`3` combined). |

---

## C. Five Multi-Variation Group Results

### Live IndexedDB Grouping Overview
Verified via strictly read-only inspection of `Archive` & `Collection` UIs on `http://localhost:3000/`:
- **Historical Archive Records:** `79` total (`64` scans with `1` variation + **`5` scans with `2` variations** + `10` unlinked back/raw scans without variations = **`69` linked source identities** producing **`74` playable definitions**).
- All 5 multi-variation groups carry **`variationName: "Standard Roster"`** on **both** variations in every group (the creator UI default at [CreatePlayableCardModal.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/CreatePlayableCardModal.tsx#L53) was not customized when the second variation was created).

---

### 1. VR MATT (`VR MATT.png`)
- **Shared Source Scan:** `archiveId: "arc-vr-matt-1b54d846ebe608e5"`
- **Variation 1:** `playableCardId: "play-1795456290785-5s55u"` | `displayName: "VR MATT"` | `variationName: "Standard Roster"` | `rarity: "SUPERVISOR"` | `department: "ADMIN"` | `shiftCost: 9` | `5/4` | Ability: `"Boss Dirt"` (`"Deal 2 damage to enemy Supervisor."`)
- **Variation 2:** `playableCardId: "play-1795460211769-7byjd"` | `displayName: "VR MATT"` | `variationName: "Standard Roster"` | `rarity: "COMMON"` | `department: "TECH"` | `shiftCost: 10` | `6/6` | Ability: `"Boss Dirt"` (`"Deal 2 damage to enemy Supervisor."`)
- **Inventory Comparison:** Matches prompt inventory (`ADMIN` `SUPERVISOR` `9` SH `5/4` + `TECH` non-Supervisor `COMMON` `10` SH `6/6`, both `Boss Dirt`).
- **Copy-Limit Finding:** Can appear in the exact same legal deck as **`1x` Variation 1 (Supervisor) + `2x` Variation 2 (Work Study) = `3` copies of VR MATT**. Only Variation 1 triggers the 1-Supervisor rule; Variation 2 is treated as an independent `2`-copy card.

### 2. Fishing Vicky (`Fishing Vicky.png`)
- **Shared Source Scan:** `archiveId: "arc-fishing-vicky-89aa57b27cba2dc4"`
- **Variation 1:** `playableCardId: "play-1795456325299-bxams"` | `displayName: "Fishing Vicky"` | `variationName: "Standard Roster"` | `rarity: "SUPERVISOR"` | `department: "ADMIN"` | `shiftCost: 6` | `6/6` | Ability: `"Staging Order 1"` (`"Opponents must deal with this character before attacking protected teammates."` — official ability title for Front Desk Guard mechanic)
- **Variation 2:** `playableCardId: "play-1795460248386-0s8k6"` | `displayName: "Fishing Vicky"` | `variationName: "Standard Roster"` | `rarity: "SUPERVISOR"` | `department: "ADMIN"` | `shiftCost: 10` | `10/5` | Ability: `"Troubleshooting"` (`"Give a random friendly character +1/+1 at the start of your shift."`)
- **Inventory Comparison:** Matches prompt inventory (note UI ability label displays `"Staging Order 1"` matching Front Desk Guard mechanics).
- **Copy-Limit Finding:** Both variations are classified as `SUPERVISOR`. Consequently, **players are blocked from putting both variations together (`1x V1 + 1x V2` is rejected)** because `DeckBuilderScreen`, `SavedDeckService`, and `validateRosterForMatch` enforce a deck-wide `supervisorCount <= 1` limit (`"Deck contains 2 Supervisor cards"`), **not** because they share an `archiveId`. Both variations *are* offered separately in Deck Builder and both receive independent Supervisor slots in AI random selection (doubling `Fishing Vicky`'s Supervisor pick probability).

### 3. Spider mom (`Spider mom.png`)
- **Shared Source Scan:** `archiveId: "arc-spider-mom-db5c5d92128069ab"`
- **Variation 1:** `playableCardId: "play-1795456347873-6uoaa"` | `displayName: "Spider mom"` | `variationName: "Standard Roster"` | `rarity: "SUPERVISOR"` | `department: "ADMIN"` | `shiftCost: 7` | `2/6` | Ability: `"Gaffer Tape Patch"` (`"Restore 3 Health to target friendly character."`)
- **Variation 2 (ACTUAL STORED VALUE DIFFERS FROM PROMPT):** `playableCardId: "play-1795460290939-43ldt"` | `displayName: "Spider mom"` | `variationName: "Standard Roster"` | **`rarity: "SUPERVISOR"`** *(prompt listed Work Study)* | `department: "TECH"` | `shiftCost: 5` | `4/5` | Ability: `"Graduating"` (`"When this card dies, give a friendly card on the battlefield +1/+2."`)
- **Inventory Discrepancy Report:** In the live `BookingWarsArchiveDB`, Variation 2 is **actually saved with `rarity: "SUPERVISOR"`** (rendering with the gold `SUPERVISOR` crown frame in Collection and `SUPERVISOR · Work Study` in Inspector).
- **Copy-Limit Finding:** Under current stored data, `1x V1 + 1x V2` is blocked only by the `1 Supervisor` limit (same reason as `Fishing Vicky`). **However**, if Variation 2 is ever corrected to a non-Supervisor rarity (`COMMON`/`UNCOMMON`/`UNIQUE`) as listed in the inventory (`WORK_STUDY`), our hypothetical simulation proves **`1x V1 (Sup) + 2x V2 (Work Study) = 3 copies` would immediately be ACCEPTED** unless source-card identity checks are implemented.

### 4. BRAIN (`BRAIN_FRONT.png`)
- **Shared Source Scan:** `archiveId: "arc-brain-front-7442ee57a037d547"`
- **Variation 1:** `playableCardId: "play-1795454044682-revcf"` | `displayName: "BRAIN"` | `variationName: "Standard Roster"` | `rarity: "UNIQUE"` | `department: "FACILITIES"` | `shiftCost: 6` | `4/5` | Ability: `"Snow Day"` (`"Return an opposing character to its owner's hand."`)
- **Variation 2:** `playableCardId: "play-1795460874897-n13ue"` | `displayName: "BRAIN"` | `variationName: "Standard Roster"` | `rarity: "UNCOMMON"` | `department: "FACILITIES"` | `shiftCost: 3` | `3/4` | Ability: `"Snow Day"` (`"Return an opposing character to its owner's hand."`)
- **Inventory Comparison:** Exact match (`UNIQUE` `6` SH `4/5` + `UNCOMMON` `3` SH `3/4`, both `Snow Day`).
- **Copy-Limit Finding:** **Full 4-copy bypass.** Because `play-1795454044682-revcf` and `play-1795460874897-n13ue` are keyed independently, a legal deck can run `2x` `UNIQUE` BRAIN + `2x` `UNCOMMON` BRAIN = **`4` combined copies of BRAIN** (plus `3`-copy `2+1` mixes), confirmed both by live UI click-testing in `DeckBuilderScreen` and by end-to-end execution through `resolveDeck`, `validateRosterForMatch`, `validateDeck`, and `AIDeckConstructionService`.

### 5. IMPOSTER MATT (`IMPOSTER MATT.png`)
- **Shared Source Scan:** `archiveId: "arc-imposter-matt-a0b8e53bbe28d52a"`
- **Variation 1:** `playableCardId: "play-1795456374520-02iuj"` | `displayName: "IMPOSTER MATT"` | `variationName: "Standard Roster"` | `rarity: "UNIQUE"` | `department: "FACILITIES"` | `shiftCost: 3` | `3/4` | Ability: `"Snow Day"` (`"Return an opposing character to its owner's hand."`)
- **Variation 2:** `playableCardId: "play-1795460377662-lz6ze"` | `displayName: "IMPOSTER MATT"` | `variationName: "Standard Roster"` | `rarity: "UNIQUE"` | `department: "BOOKING"` | `shiftCost: 6` | `2/6` | Ability: `"Timbits"` (`"At the end of your turn, give one Work Study card +1 Attack."`)
- **Inventory Comparison:** Exact match (`UNIQUE` `FACILITIES` `3` SH `3/4` `Snow Day` + `UNIQUE` `BOOKING` `6` SH `2/6` `Timbits`).
- **Copy-Limit Finding:** **Full 4-copy bypass.** A legal deck can run `2x` `FACILITIES` IMPOSTER MATT + `2x` `BOOKING` IMPOSTER MATT = **`4` combined copies of IMPOSTER MATT** across all layers.

---

## D. Exploit Test Matrix (Executed In-Memory Against Production Code)

All `25` variation scenarios plus the duplicate-row same-ID check were executed in an isolated `fake-indexeddb` + `MemoryKeyValueStore` harness invoking the actual production validation functions (`DeckBuilderScreen` `addCardToDeck` rule logic, `SavedDeckService.resolveDeck`, `validateRosterForMatch`, and `engine/state.ts:validateDeck`). *In this table, **`BYPASSED`** highlights scenarios that exceed the intended source-card limit yet are ACCEPTED by production code.*

| Group | Scenario | Copies of Source ID | `DeckBuilder` Add | `SavedDeckService` `resolveDeck` | `validateRosterForMatch` | Engine `validateDeck` | Governing Key / Explanation |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| **VR MATT** | `2x V1` (Supervisor) | 2 Sup | REJECTED | REJECTED | REJECTED | ACCEPTED* | `playableCardId` `...5s55u`: UI/bridge block `>1` Supervisor (`validateDeck` only checks 2-copy ID cap). |
| **VR MATT** | `2x V2` (Work Study) | 2 WS | ACCEPTED | ACCEPTED | ACCEPTED | ACCEPTED | Valid `2`-copy non-Supervisor card (`...7byjd`). |
| **VR MATT** | `1x V1 (Sup) + 1x V2 (WS)` | **2** | ACCEPTED | ACCEPTED | ACCEPTED | ACCEPTED | Treated as unrelated IDs (`...5s55u` & `...7byjd`). *(Mixed Sup+WS `<=2`)* |
| **VR MATT** | `1x V1 (Sup) + 2x V2 (WS)` | **3** | **BYPASSED (ACCEPTED)** | **BYPASSED (ACCEPTED)** | **BYPASSED (ACCEPTED)** | **BYPASSED (ACCEPTED)** | `isSupervisor` true only on `...5s55u`; `...7byjd` gets fresh 2-copy allowance (`card.id`). |
| **VR MATT** | `2x V1 (Sup) + 2x V2 (WS)` | 4 | REJECTED | REJECTED | REJECTED | BYPASSED* | UI/bridge reject `2x` Supervisor `...5s55u`. |
| **Fishing Vicky** | `2x V1` (Supervisor) | 2 | REJECTED | REJECTED | REJECTED | ACCEPTED* | Rejected by `isSupervisorCard()` `<= 1` limit (`...bxams`). |
| **Fishing Vicky** | `2x V2` (Supervisor) | 2 | REJECTED | REJECTED | REJECTED | ACCEPTED* | Rejected by `isSupervisorCard()` `<= 1` limit (`...0s8k6`). |
| **Fishing Vicky** | `1x V1 (Sup) + 1x V2 (Sup)` | 2 | REJECTED | REJECTED | REJECTED | ACCEPTED* | **Rejected ONLY by `supervisorCount > 1` rule**, not shared `archiveId`. |
| **Fishing Vicky** | `1x V1 + 2x V2` | 3 | REJECTED | REJECTED | REJECTED | ACCEPTED* | Rejected (`3 Supervisor cards`). |
| **Fishing Vicky** | `2x V1 + 2x V2` | 4 | REJECTED | REJECTED | REJECTED | BYPASSED* | Rejected (`4 Supervisor cards`). |
| **Spider mom (Actual Stored)** | `2x V1` (Supervisor) | 2 | REJECTED | REJECTED | REJECTED | ACCEPTED* | Actual DB has both as `SUPERVISOR`; rejected by `supervisorCount > 1`. |
| **Spider mom (Actual Stored)** | `2x V2` (Supervisor) | 2 | REJECTED | REJECTED | REJECTED | ACCEPTED* | Rejected by `supervisorCount > 1` (`...43ldt` has `rarity: 'SUPERVISOR'`). |
| **Spider mom (Actual Stored)** | `1x V1 (Sup) + 1x V2 (Sup)` | 2 | REJECTED | REJECTED | REJECTED | ACCEPTED* | **Rejected ONLY by `supervisorCount > 1`**, not shared `archiveId`. |
| **Spider mom (Hypothetical V2=WS)** | `1x V1 (Sup) + 1x V2 (WS)` | **2** | ACCEPTED | ACCEPTED | ACCEPTED | ACCEPTED | Distinct `playableCardId` keys allow mixing Sup + WS. |
| **Spider mom (Hypothetical V2=WS)** | `1x V1 (Sup) + 2x V2 (WS)` | **3** | **BYPASSED (ACCEPTED)** | **BYPASSED (ACCEPTED)** | **BYPASSED (ACCEPTED)** | **BYPASSED (ACCEPTED)** | **Would bypass cleanly if V2 is changed from `SUPERVISOR` to `WORK_STUDY`.** |
| **BRAIN** | `2x V1` (`UNIQUE`) | 2 | ACCEPTED | ACCEPTED | ACCEPTED | ACCEPTED | Legal `2`-copy limit on `play-1795454044682-revcf`. |
| **BRAIN** | `2x V2` (`UNCOMMON`) | 2 | ACCEPTED | ACCEPTED | ACCEPTED | ACCEPTED | Legal `2`-copy limit on `play-1795460874897-n13ue`. |
| **BRAIN** | `1x V1 + 1x V2` | **2** | ACCEPTED | ACCEPTED | ACCEPTED | ACCEPTED | `1 + 1 = 2` copies (legitimate cross-variation count if shared cap is `2`). |
| **BRAIN** | `2x V1 + 1x V2` | **3** | **BYPASSED (ACCEPTED)** | **BYPASSED (ACCEPTED)** | **BYPASSED (ACCEPTED)** | **BYPASSED (ACCEPTED)** | Distinct `playableCardId` keys bypass the 2-copy source-card limit. |
| **BRAIN** | `2x V1 + 2x V2` | **4** | **BYPASSED (ACCEPTED)** | **BYPASSED (ACCEPTED)** | **BYPASSED (ACCEPTED)** | **BYPASSED (ACCEPTED)** | **Full 4-copy bypass** accepted identically by UI, Bridge, and Engine! |
| **IMPOSTER MATT** | `2x V1` (`UNIQUE`) | 2 | ACCEPTED | ACCEPTED | ACCEPTED | ACCEPTED | Legal `2`-copy limit on `play-1795456374520-02iuj`. |
| **IMPOSTER MATT** | `2x V2` (`UNIQUE`) | 2 | ACCEPTED | ACCEPTED | ACCEPTED | ACCEPTED | Legal `2`-copy limit on `play-1795460377662-lz6ze`. |
| **IMPOSTER MATT** | `1x V1 + 1x V2` | **2** | ACCEPTED | ACCEPTED | ACCEPTED | ACCEPTED | `1 + 1 = 2` copies. |
| **IMPOSTER MATT** | `2x V1 + 1x V2` | **3** | **BYPASSED (ACCEPTED)** | **BYPASSED (ACCEPTED)** | **BYPASSED (ACCEPTED)** | **BYPASSED (ACCEPTED)** | Distinct `playableCardId` keys bypass the 2-copy source-card limit. |
| **IMPOSTER MATT** | `2x V1 + 2x V2` | **4** | **BYPASSED (ACCEPTED)** | **BYPASSED (ACCEPTED)** | **BYPASSED (ACCEPTED)** | **BYPASSED (ACCEPTED)** | **Full 4-copy bypass** accepted identically by UI, Bridge, and Engine! |
| **Bonus: Same-ID Dup Rows** | `[2x BRAIN V1, 2x BRAIN V1]` | 4 | N/A | **BYPASSED** | **BYPASSED** | **REJECTED** | `SavedDeckService.resolveDeck` and `validateRosterForMatch` inspect `entry.quantity > 2` per row instead of summing identical `cardId` rows; `engine/state.ts:validateDeck` catches `4` copies (`play-...revcf exceeds 2-copy limit`). |

*\*Note: `engine/state.ts:validateDeck` (`L393-421`) enforces `30` cards and `<= 2` copies per `card.id`; it does not inspect `isSupervisorCard()` itself (Supervisor `<= 1` limit is enforced at UI/SavedDeckService/MatchBridge layers).*

---

## E. AI Deck Construction Findings (`AIDeckConstructionService`)

### Root Causes in `src/ui/archive/aiDeckBuilder.ts`
1. **Identity Blindness (`L364-380`, `L461-852`):** `filterEligibleCards()` deduplicates solely by `card.templateId || card.id`. Both `BRAIN` variations (`revcf`, `n13ue`) and both `IMPOSTER MATT` variations (`02iuj`, `lz6ze`) sit side-by-side in `nonSupervisors`, each capped independently at `selected.get(id) < 2`.
2. **`2x` Supervisor Pool Representation (`L207-249`, `L422-446`):** `supervisors` contains **10** entries corresponding to only **8** source Supervisors (`Fishing Vicky` appears twice; `Spider mom` appears twice). `prng.pick(supervisors)` selects uniformly across rows (unless department bias applies), giving `Fishing Vicky` and `Spider mom` **double the selection share** of single-variation Supervisors like `Dave` or `Maya`.

### Executed 600-Deck Simulation Results (Matching Live 96-Card Catalog)
Constructed `600` AI decks (`100` deterministic seeds × all `6` difficulty tiers from `FIRST_YEAR` through `THESIS_DEFENCE` against a `96`-card catalog mirroring live DB counts: `22` official + `10` multi-variation imported + `64` single-variation imported = `10` Supervisors / `86` Non-Supervisors):

| Metric Observed Across 600 AI Decks | Count | Notes & Severity |
| :--- | :---: | :--- |
| **`BRAIN` exceeding 2 copies combined (`3` or `4` copies)** | **`26 / 600` (4.3%)** | `6` decks with `3` copies; **`20` decks with `4` copies!** Worst in `THESIS_DEFENCE`: **`13 / 100` (13.0%)** decks run `3–4` copies of BRAIN because both variations score well on ability + `FACILITIES` synergy (`fillThesisDefence` `L761-805`). |
| **`IMPOSTER MATT` exceeding 2 copies combined (`3` or `4` copies)** | **`19 / 600` (3.2%)** | `9` decks with `3` copies; **`10` decks with `4` copies** (`FIRST_YEAR`: 9, `WORK_STUDY`: 4, `TECHNOLOGIST`: 6). |
| **`BRAIN` / `IMPOSTER MATT` appearing at all vs. single-variation card** | **`165`** & **`169` / `600`** (~**27.8%**) vs **`56 / 600`** (**9.3%**) | Multi-variation cards enter **~`3.0x` as many AI decks** as an equivalent single-variation imported card (`~28%` vs `9.3%`). |
| **`VR MATT` Supervisor + Work Study combined (`1 Sup + 1-2 WS`)** | **`3 / 600` (0.5%)** | `2` decks had `1 Sup + 2 WS` (`3` copies), `1` deck had `1 Sup + 1 WS`. Occurs when `VR MATT` (`ADMIN`) is Supervisor and `TECH` Work Study `VR MATT` fills the 29-card pool. |
| **Supervisor Selection Share Distortion** | `Spider mom`: **`126 / 600` (21.0%)**, `Fishing Vicky`: **`120 / 600` (20.0%)** | Together `Fishing Vicky` + `Spider mom` lead **`41.0%`** (`246 / 600`) of AI matches vs. **`25.0%`** theoretical fair share for `2 / 8` Supervisors; `maya_warden` (`72 / 600`, `12.0%`), `dave_maestro` (`90 / 600`, `15.0%`), `vr_matt` (`36 / 600`, `6.0%`), `single-0/1/2` (`18`, `42`, `96`). |

---

## F. Collection and Deck Builder UI Findings (Observed Live on `http://localhost:3000/`)

1. **Collection Source vs. Variation Ambiguity (`CardCollectionScreen`):**
   - Header shows `TOTAL CARDS 96`, `IMPORTED 74`, `SUPERVISORS 10`, `UNIQUES 20`, `UNCOMMONS 14`, plus `+74 PHYSICAL`.
   - It does **not** report or distinguish **`69` unique imported source cards** vs. **`74` playable variations**.
   - Searching for any of the 5 multi-variation names renders **two separate top-level cards** with identical names, no variation sub-label, and no indicator showing they belong to the same physical card scan (`CardInspectorModal` displays `Template: play-...` only, ignoring `variationName` and `archiveId`).
2. **Deck Builder Misleading Feedback & Absent Identity Grouping (`DeckBuilderScreen`):**
   - Deck Builder header displays **`0` count indicators** (no total catalog size, no source-identity count vs. variation count — whereas [DeckBuilderScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/DeckBuilderScreen.tsx#L551-L553) computes `importedCatalogCount`, it is only used to toggle the `IMPORTED` filter visibility).
   - Multi-variation tiles omit `variationName` (`"Standard Roster"` is invisible in both Collection and Deck Builder tiles) and render as completely unrelated tiles.
   - Copy badges show nothing (`0`) until added, then track `1 / 2`, `2 / 2 MAX COPIES` strictly per `playableCardId`. **Live verified:** Adding `2` copies of `BRAIN` Var 1 (`6` SH `UNIQUE`) triggered `2 / 2` + `MAX COPIES` overlay on Var 1 while leaving `BRAIN` Var 2 (`3` SH `UNCOMMON`) completely un-badged, un-disabled, and freely clickable for copies `3` and `4`.
   - Active right-pane roster lists rows identically by `card.name`, so a deck with `2x` BRAIN Var 1 and `2x` BRAIN Var 2 renders two separate identical-looking `"BRAIN"` rows (`2` + `2`), visually hiding which variation is which and masking the 4-copy violation.

---

## G. Existing Test Coverage & Evidence Classification

### 1. Executed Existing Automated Tests (`223 / 223` passing across `52` suites, read-only)
Executed `deckBuilder.test.ts`, `matchIntegration.test.ts`, `ai_deck_construction.test.ts`, `stage4c_2d_ai_deck.test.ts`, `core_engine.test.ts`, and `archive.test.ts`:
- `archive.test.ts:400-468` verifies storing 2 playable variations linked to a single `archiveId` (`arc-sarah-root`).
- `deckBuilder.test.ts:377-445`, `matchIntegration.test.ts:324-356`, `core_engine.test.ts:80-86` test single-ID 2-copy caps (`{ cardId: 'sarah_cable', quantity: 3 }`) and different-Supervisor 1-Supervisor limits (`dave_maestro` + `maya_warden`).
- **Missing Coverage:** **Zero** existing tests across the entire repository test:
  * two different `playableCardId` variations sharing an `archiveId` against the 2-copy deck limit;
  * `1x` Supervisor variation + `2x` Work Study variation of the same source card;
  * AI deck construction copy counts or Supervisor probability aggregated by `archiveId`;
  * duplicate-row same-`cardId` entries in `SavedDeck.cards` (`resolveDeck` / `validateRosterForMatch`).

### 2. Evidence Sources Explicitly Separated
- **Executed Existing Tests:** All `223` tests above passed cleanly (`0` fail).
- **Executed In-Memory Diagnostic Simulations:** Temporary `node --import tsx -e` runs against `fake-indexeddb` + `MemoryKeyValueStore` calling real production classes (`ArchiveStorage`, `CardCompatibilityValidator`, `CardBridge`, `SavedDeckService`, `validateRosterForMatch`, `AIDeckConstructionService`, `validateDeck`, and replicating `DeckBuilderScreen.addCardToDeck`). Produced all `25` scenario results in §D, duplicate-row check, and `600`-deck AI statistics in §E.
- **Static Source Code Inspection:** Direct `read_file` and `grep` verification across `state.ts`, `types.ts`, `archive/types.ts`, `storage.ts`, `cardCompatibilityValidator.ts`, `cardBridge.ts`, `matchBridge.ts`, `savedDeckService.ts`, `aiDeckBuilder.ts`, `DeckBuilderScreen.tsx`, `CardCollectionScreen.tsx`, `CardArchiveScreen.tsx`, `MainMenuScreen.tsx`, and `CreatePlayableCardModal.tsx`.
- **Live Browser Observations (`BROWSER_HOST_FACTS` verified on `http://localhost:3000`, zero blocked origins):** Confirmed live `79` Archive scans (`64` 1-var + `5` 2-var + `10` unlinked), all `10` variation `playableCardId`s & displayed stats (discovering `Spider mom` V2 is stored as `SUPERVISOR`), `Collection` totals (`96` total / `74` imported / `10` Sups / `20` Uniques / `14` Uncommons), and `DeckBuilderScreen` local-state click behavior (reverted via reload without saving).
- **Assumptions / Unverified Internal IndexedDB Fields:** Because `webview_browser` blocks guest JS execution (`page.evaluate` / `indexedDB.open`) and the JSON backup download returned a `blob:` URL with `path() === null`, raw IndexedDB-only JSON fields (`isWorkStudy`, `isSupervisor`, `subtype`, `keywords` vs `abilityId`, `createdAt`, `updatedAt`, and whether any record holds `archiveId: null`) could not be dumped directly and are inferred where consistent with observed UI rendering (`SUPERVISOR` crown frame on `Spider mom` V2, `Work Study` / `UNIQUE` badges).

---

## H. Recommended Smallest Safe Architectural Correction

To enforce copy limits on **source-card identity** while preserving every one of the `69` imported source identities and all `74` playable variations (selecting zero "canonical" winners and deactivating zero alternatives):

### 1. Canonical Identity Propagation & Shared Copy-Identity Helper
Introduce an optional **`sourceCardId?: string`** (populated from `playable.archiveId`, falling back to `templateId`/`id` for official or orphan digital cards) and optional **`variationName?: string`** across:
- `GameViewCard` ([src/ui/types.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/types.ts)) — populated in `CardBridge.convertPlayableToGameViewCard()` and `convertEngineToVisualState()`.
- `CardDefinition` ([src/engine/state.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/state.ts)) — populated in `CardCompatibilityValidator.validate()` and `validateImportedCard()`.
- Add a pure shared helper in engine-safe code (and re-exported/mirrored cleanly for UI so `src/engine/` retains 0 UI imports):
  ```ts
  getCardCopyIdentity(card: { sourceCardId?: string; id: string; templateId?: string }): string
  // returns card.sourceCardId || card.templateId || card.id
  ```
- Every Deck Builder, `SavedDeckService.resolveDeck()`, `validateRosterForMatch()`, and `engine/state.ts:validateDeck()` **first aggregates counts by `cardId` (preventing duplicate-row bypass)** AND aggregates non-Supervisor / total copies **by `getCardCopyIdentity(card)` (`<= 2` combined across variations)**.

### 2. Required Director Policy Decision Before Implementing Supervisor + Work Study Cross-Group Rule
For `VR MATT` (and `Spider mom` if V2 is ever changed from Supervisor to Work Study), a single source scan has **1 `SUPERVISOR` variation + 1 `WORK_STUDY` variation**. The Director should approve which rule governs a source card shared between a Supervisor leader and a non-Supervisor Work Study variation:
- **Option A (Recommended — Strict Source Identity Cap of `<= 2` OR Mutually Exclusive):** Either enforce **`total copies per sourceCardId <= 2` AND disallow using the same character as both your Supervisor leader AND Work Study minions (`0` Work Study copies allowed if its Supervisor variation is already your deck's Supervisor)**, OR
- **Option B (Unified Numeric Cap `<= 2` across all rarities):** Allow up to `1` Supervisor + `1` Work Study (`1 + 1 = 2` total copies of `VR MATT`), blocking `1 + 2 = 3`. *(Simpler pure numeric cap, though less thematic if a character shouldn't supervise themselves simultaneously.)*

### 3. Fair AI Source-Grouped Selection (Preserving All 74 Variations)
In [src/ui/archive/aiDeckBuilder.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiDeckBuilder.ts):
- **Supervisor Selection:** Group `supervisors` by `sourceCardId` first (`Map<string, GameViewCard[]>`), `prng.pick` a **source identity**, and then `prng.pick` one of its Supervisor variations. Every source Supervisor now has equal baseline probability while all variations remain playable.
- **Non-Supervisor Selection (`map selectedBySourceId`):** Maintain **both** per-variation `selected: Map<playableCardId, number>` and per-source `sourceTotals: Map<sourceCardId, number>`. Whenever `sourceTotals.get(sourceId) >= 2`, block adding any sibling variation of that card. When scoring/shuffling `pool`, either weight/group by `sourceCardId` (pick source identity -> pick best/random variation within budget `2 - sourceTotals.get(sourceId)`) so multi-variation cards stop appearing `3x` more often in AI decks while still giving every variation exposure.

### 4. Non-Intrusive Collection & Deck Builder UX Fixes
- In `DeckBuilderScreen`, compute remaining legal copies using `sourceTotals[sourceCardId]`; show `combinedCount / 2` (or `"2 / 2 Source Limit"`) across sibling variation tiles and display a subtle badge with `variationName` (or distinct stats subtitle) on multi-variation tiles and right-pane deck rows.
- In `CardCollectionScreen`, add a lightweight summary readout (`69 Unique Cards · 74 Playable Variations`) without hiding any variations.

---

## I. Proposed Staged Implementation & Regression-Test Plan (**NOT IMPLEMENTED**)

*(Awaiting explicit Director authorization before executing any phase below.)*

1. **Stage 1 — Director Lock & Identity Propagation (Pure Read/Metadata Addition):**
   - Confirm Director choice on **VR MATT / Mixed Sup+WS rule** (Option A mutually exclusive vs. Option B `1 + 1 <= 2`) and confirm whether **`Spider mom` Variation 2** (`43ldt`) should stay `SUPERVISOR` or be investigated for future correction (out of copy-limit fix scope unless authorized).
   - Add optional `sourceCardId?: string` and `variationName?: string` to `CardDefinition`, `ImportedCardPayload`, `GameViewCard`; propagate `playable.archiveId` from `CardBridge` & `CardCompatibilityValidator`. Keep `src/engine/` 100% pure TS.
2. **Stage 2 — Unified Copy-Limit Enforcement:**
   - Update `engine/state.ts:validateDeck`, `SavedDeckService.resolveDeck` & `saveDeck`, `matchBridge.ts:validateRosterForMatch`, and `DeckBuilderScreen.tsx` to aggregate copy counts by `getCardCopyIdentity()` (plus aggregate duplicate same-`cardId` rows safely before checking `> 2`).
3. **Stage 3 — AI Deck Builder Source-Identity Grouping:**
   - Update `AIDeckConstructionService` to track `sourceTotals` (`<= 2`) across all 6 difficulty tiers + `forceIncludeCardIds` + `ensureExact29Cards()`, and pick Supervisors via two-stage `sourceCardId -> variation` selection.
4. **Stage 4 — Non-Intrusive UI Feedback Updates:**
   - Update `DeckBuilderScreen` tiles & active roster list to reflect combined source copy counts and show variation hints; update `CardCollectionScreen` subtitle to distinguish `69` unique imported cards vs. `74` playable variations (while keeping all `74` active).
5. **Stage 5 — Multi-Variation Regression Suite & Verification Gates:**
   - Author permanent automated tests covering all 5 multi-variation groups (`VR MATT`, `Fishing Vicky`, `Spider mom` actual + hypothetical, `BRAIN`, `IMPOSTER MATT`), `1+1`, `2+1`, `2+2`, `Dup-Row`, AI `600`-deck copy/weighting invariants, full repo test suite, `tsc --noEmit`, `npm run build`, live browser verification, and Independent QA review.
