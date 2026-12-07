# BOOKING WARS — STAGE 9 RARE SCHEMA REPAIR PROPOSAL
## Clean Four-Concept Separation, Legacy 5-Tier Compatibility & Three-Tier Staged Implementation Plan

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Task Type:** Strictly Read-Only Architecture & Repair Design (`Implementation Authorization: NONE`)  
**Date:** 2026-11-24  
**Authoritative Protocol:** [`AGENTS.md`](./AGENTS.md), [`MULTI_AGENT_ENGINEERING_PROTOCOL.md`](./MULTI_AGENT_ENGINEERING_PROTOCOL.md)  
**Companion Forensic Report:** [`STAGE9_RARE_CARD_FORENSIC_INVESTIGATION.md`](./STAGE9_RARE_CARD_FORENSIC_INVESTIGATION.md)  
**Companion Regression Matrix:** [`STAGE9_RARE_REGRESSION_TEST_MATRIX.md`](./STAGE9_RARE_REGRESSION_TEST_MATRIX.md)

---

## 1. ARCHITECTURAL DESIGN GOALS & STRICT BOUNDARIES

Per the Stage 9 architectural mandate:
1. **Separate All Four Domain Concepts Cleanly:**
   - **Card Rarity** (`COMMON` / `UNCOMMON` / `RARE` / `SUPERVISOR`)
   - **Supervisor Status** (`isSupervisor: boolean`, `subtype: 'SUPERVISOR'`)
   - **Work Study Classification** (`isWorkStudy: boolean`, `subtype: 'WORK_STUDY'`)
   - **Faculty Classification** (`subtype: 'FACULTY'`, `isWorkStudy: false`, derived helper `isFacultyCard`)
2. **Prohibited Shortcuts (Rejected Explicitly):**
   - Do **NOT** map `'RARE'` into `'DEPARTMENT_CHAIR'` (`band-aid` conflation).
   - Do **NOT** map `'RARE'` into `'SUPERVISOR'`.
   - Do **NOT** invent a synthetic classification merely to bypass `validateImportedCard()`.
   - Do **NOT** auto-promote any character into `SUPERVISOR` merely because `displayName` contains `'supervisor'`.
3. **Preserve All Persisted Records Non-Destructively:** All `79` Archive scans, all `74` `PlayableCardDefinition` rows, all `22` built-in Official cards, and all `localStorage` saved decks keep working with **zero database wipes or schema resets**.
4. **Preserve Pure Engine Isolation:** [`src/engine/`](./src/engine/) stays 100% pure TypeScript with zero UI, React, DOM, or IndexedDB imports.

---

## 2. CANONICAL FOUR-CONCEPT SCHEMA SPECIFICATION

### 2.1 Recommended Canonical Type Definitions (`Zero New Artificial Classifications`)

Using existing approved project terminology (`COMMON`, `UNCOMMON`, `RARE`, `SUPERVISOR`, `WORK_STUDY`, `FACULTY`, `SUPERVISOR`):

```typescript
// Canonical Runtime & Persistence Rarity (matches existing UI + CardCollection + DeckBuilder)
export type CardRarity = 'COMMON' | 'UNCOMMON' | 'RARE' | 'SUPERVISOR';

// Legacy Phase 2C-A Import Vocabulary (accepted cleanly for backwards-compatible fixtures/imports)
export type LegacyImportRarity =
  | 'STUDENT_WORKER'    // Maps cleanly to 'COMMON' rarity
  | 'SHIFT_LEAD'        // Maps cleanly to 'UNCOMMON' rarity
  | 'SUPERVISOR'        // Maps to 'SUPERVISOR' rarity
  | 'DEPARTMENT_CHAIR'  // Maps cleanly to 'RARE' rarity (epic tier, NOT a role override)
  | 'DEANS_LIST';       // Maps cleanly to 'RARE' rarity (legendary tier, NOT a role override)

// Character Subtype Classification (existing project taxonomy)
export type CharacterSubtype = 'WORK_STUDY' | 'FACULTY' | 'SUPERVISOR';
```

### 2.2 Recommended Field Matrix Across All Key Data Structures

| Concept | `PlayableCardDefinition` (`src/ui/archive/types.ts`) | `ImportedCardPayload` (`src/engine/card_importer.ts`) | `CardDefinition` & `CardInstance` (`src/engine/state.ts`) | `GameViewCard` (`src/ui/types.ts`) |
| :--- | :--- | :--- | :--- | :--- |
| **1. Card Rarity** | `rarity: CardRarity` *(already exists)* | `rarity: CardRarity \| LegacyImportRarity` | `rarity?: string` *(canonicalized `'COMMON' \| 'UNCOMMON' \| 'RARE' \| 'SUPERVISOR'`)* | `rarity: CardRarity` *(already exists — preserve `RARE`/`UNCOMMON` in `matchBridge`!)* |
| **2. Supervisor Status** | **Add optional:** `isSupervisor?: boolean` (`subtype?: CharacterSubtype`) | **Add optional:** `isSupervisor?: boolean; subtype?: string` | **Add optional:** `isSupervisor?: boolean` (`subtype?: string` already exists) | **Add optional:** `isSupervisor?: boolean; subtype?: CharacterSubtype` |
| **3. Work Study Classification** | **Add optional:** `isWorkStudy?: boolean` (`subtype?: CharacterSubtype`) | **Add optional:** `isWorkStudy?: boolean; subtype?: string` | Already exists: `isWorkStudy?: boolean; subtype?: string` | **Add optional:** `isWorkStudy?: boolean` |
| **4. Faculty Classification** | Represented cleanly via `subtype: 'FACULTY'`, `isWorkStudy: false` | Represented cleanly via `subtype: 'FACULTY'`, `isWorkStudy: false` | Already represented via `subtype: 'FACULTY'`, `isWorkStudy: false` | Represented cleanly via `subtype: 'FACULTY'`, `isWorkStudy: false` |
| **Department Tracking** *(Match View Fidelity)* | `department: Department` *(already exists)* | **Optional:** `department?: string` *(theme metadata only)* | **Optional:** `department?: string` *(copied only for UI `matchBridge` fidelity; zero engine mechanics read it)* | `department: Department` *(already exists)* |

**Canonical Shared Helper Functions (Pure & Reusable):**
- `isSupervisorCard(card)`: Returns `true` iff `card.isSupervisor === true || card.subtype === 'SUPERVISOR' || card.rarity === 'SUPERVISOR'`. Notice: `'RARE'` returns `false`, and `'supervisor'` inside `displayName` NEVER triggers it!
- `isFacultyCard(card)`: Returns `true` iff `card.cardType === 'CHARACTER' && card.subtype === 'FACULTY' && !isSupervisorCard(card)` (maintaining built-in legacy compatibility ONLY where already explicit, e.g. `prof_hendershot`).
- `isWorkStudyCard(card)` (`abilities.ts:1109`): Preserves exact existing Stage 7 contract — rejects non-`CHARACTER`, `isWorkStudy === false`, `subtype !== 'WORK_STUDY'`, `rarity === 'SUPERVISOR'`, and `isSupervisor === true`, and accepts positive `isWorkStudy === true || subtype === 'WORK_STUDY'`.

---

## 3. VALIDATION, LEGACY CONVERSION, SERIALIZATION & MIGRATION RULES

### 3.1 Authoritative Validation Rules (`validateImportedCard` & `cardCompatibilityValidator`)

| Combination Tested | Validation Result | Exact Rationale / Rule |
| :--- | :---: | :--- |
| **`CHARACTER` + `rarity: 'RARE'` + `subtype: 'WORK_STUDY'`, `isWorkStudy: true`, `isSupervisor: false`** | **`VALID`** | Unlocks all `10` blocked `RARE` Work Study Characters (`DARIK CHAOS`..`IMPOSTER MATT`). |
| **`CHARACTER` + `rarity: 'RARE'` + `subtype: 'FACULTY'`, `isWorkStudy: false`, `isSupervisor: false`** | **`VALID`** | Unlocks `RARE` Faculty Characters (`Prof. Arthur Pendelton`, `Prof. Helena Thorne`, etc.). |
| **`CHARACTER` + `rarity: 'SUPERVISOR'` + `isSupervisor: true`, `subtype: 'SUPERVISOR'`, `isWorkStudy: false`** | **`VALID`** | Standard Supervisor leadership card (`1` per deck). |
| **`CHARACTER` + `rarity: 'SUPERVISOR'` (or `isSupervisor: true`) + `isWorkStudy: true` / `subtype: 'WORK_STUDY'`** | **`INVALID`** | Rejects `"Supervisor card cannot be classified as Work Study."` — preserves core invariant. |
| **`CHARACTER` + `subtype: 'FACULTY'` + `isWorkStudy: true`** (or **`isSupervisor: true` + `subtype: 'FACULTY'`**) | **`INVALID`** | Rejects `"Classification conflict: Faculty character cannot also be Work Study / Supervisor."` |
| **Non-`CHARACTER` (`EQUIPMENT`, `INCIDENT`, `POLICY`) + `isWorkStudy: true` / `subtype: 'WORK_STUDY'`** | **`INVALID`** | Rejects `"Non-character card (<type>) cannot be classified as Work Study."` |
| **`CHARACTER` + `rarity: 'COMMON'` + `displayName: "Assistant Supervisor Tim"` + `subtype: 'WORK_STUDY'`, `isWorkStudy: true`, `isSupervisor: false`** | **`VALID`** | Eliminates accidental name-substring auto-promotion bug (`CreatePlayableCardModal:167`, `validator:299`). |

**Note on Rarity `'SUPERVISOR'` Semantics:** Why keep `rarity === 'SUPERVISOR'` setting `isSupervisor = true` (unless contradictory)? Because every existing Supervisor across `CARD_LIBRARY`, `DeckBuilderScreen`, `savedDeckService`, `aiDeckBuilder`, `matchBridge`, and all `6` imported Supervisors stores `rarity: 'SUPERVISOR'` as its persisted identifier without necessarily carrying a separate `isSupervisor: true` boolean in older IndexedDB rows! Allowing `isSupervisor = Boolean(card.isSupervisor || card.subtype === 'SUPERVISOR' || card.rarity === 'SUPERVISOR')` preserves 100% compatibility for all existing Supervisors while cleanly separating `'RARE'`, `'UNCOMMON'`, and `'COMMON'`.

### 3.2 Explicit Legacy 5-Value Rarity Conversion Rules

In [`src/engine/card_importer.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/card_importer.ts), accept **both** modern rarities (`COMMON`, `UNCOMMON`, `RARE`, `SUPERVISOR`) as zero-warning canonical rarities **and** legacy 5-value rarities via an explicit non-destructive mapping:

| Incoming `payload.rarity` | Normalized `CardDefinition.rarity` | Sets `isSupervisor`? | Forces `isWorkStudy` or `subtype`? | Diagnostic Behavior |
| :--- | :---: | :---: | :---: | :--- |
| `'COMMON'` | `'COMMON'` | No | No | Zero warnings (Canonical) |
| `'UNCOMMON'` | `'UNCOMMON'` | No | No | Zero warnings (Canonical) |
| `'RARE'` | `'RARE'` | No | No | Zero warnings (Canonical) |
| `'SUPERVISOR'` | `'SUPERVISOR'` | Yes *(legacy + canonical sup role)* | No *(must not conflict with `WORK_STUDY`)* | Zero warnings (Canonical). If legacy test fixture ever sent `'SUPERVISOR'` + `WORK_STUDY`, still rejects conflict clearly (diagnostic error — never silently reclassifies). |
| `'STUDENT_WORKER'` *(Legacy)* | `'COMMON'` | No | **NO** *(passes existing `INCIDENT` test `gameplay_audit_repairs.test.ts:156`!)* | Emits non-blocking info/deprecation note or silent alias normalization (`card.valid = true`) preserving card type. |
| `'SHIFT_LEAD'` *(Legacy)* | `'UNCOMMON'` | No | **NO** | Preserves `INCIDENT` / `EQUIPMENT` / `CHARACTER` classification cleanly. |
| `'DEPARTMENT_CHAIR'` *(Legacy)* | `'RARE'` | No *(epic rarity tier, as used on `Maya, Gear Cage Warden` `bw-002` in `CommandCenterScreen.tsx:68`, distinct from Supervisor role)* | **NO** | Maps rarity tier `'Epic'` → `'RARE'` + logs non-destructive legacy migration warning; **never** changes classification or promotes to `SUPERVISOR`. |
| `'DEANS_LIST'` *(Legacy)* | `'RARE'` | No | **NO** *(preserves `POLICY` on `bw-006`!)* | Maps rarity tier `'Legendary'` → `'RARE'` + logs legacy migration warning; **never** forces `SUPERVISOR` or `FACULTY`. |
| Unknown / Invalid string (e.g., `'MYTHIC'`) | Default `'COMMON'` *(or warning)* | No | No | Emits explicit diagnostic warning `Rarity '<x>' is not recognized; defaulted cleanly to 'COMMON' (role classification unchanged).` |

### 3.3 Serialization, Deserialization & Migration Strategy (`Zero Destructive DB Edits`)

- **Deserialization (`storage.ts` & `cardAccessors.ts`):** Existing `PlayableCardDefinition` rows inside `BookingWarsArchiveDB` (`playable_definitions`, `74` records) **already store** `rarity: 'RARE'` + `{ isWorkStudy: true, subtype: 'WORK_STUDY' }`! Because `cardAccessors.normalizePlayableDefinition()` (`L138-151`) uses object spread (`{ ...card, attack, health, ... }`), **zero IndexedDB `DB_VERSION` upgrade or bulk record rewrite is needed**.
- **Runtime Backfill Derivation (`cardCompatibilityValidator.ts` & `cardBridge.ts`):** When loading older `PlayableCardDefinition` records where `isSupervisor` or `subtype` was omitted:
  - Derive `isSupervisor = Boolean(card.isSupervisor || card.subtype === 'SUPERVISOR' || card.rarity === 'SUPERVISOR')` (no longer matching arbitrary `'supervisor'` substring in `displayName`!).
  - Preserve existing `Faculty` heuristic (`subtype === 'FACULTY' || keywords.includes('Tenured Immunity') || displayName.includes('Prof.')`) ONLY when `card.subtype` was not explicitly set to `'WORK_STUDY'` or `'SUPERVISOR'` (or let explicit saved `subtype` always win!).
  - Explicitly copy `{ rarity, subtype, isWorkStudy, isSupervisor }` onto `CardDefinition` → `CardInstance` → `GameViewCard` so rarity and classification survive every hand/board/deck transition intact.
- **No Schema Migration Risk:** Rolling back requires restoring TypeScript files from `/tmp/` backup only—IndexedDB records remain 100% intact and untouched.

---

## 4. STAGED IMPLEMENTATION PROPOSAL

> **Critical Prerequisite Dependency:** Because **`BRAIN` Var 1** (`6` SH `RARE` `Snow Day`) and **`IMPOSTER MATT` Vars 1 & 2** (`RARE`) are among the `10` blocked records, deploying **Stage A** onto the live `BookingWarsArchiveDB` immediately unlocks all `10` definitions and allows **`4`-copy `BRAIN` and `4`-copy `IMPOSTER MATT` decks** unless Multi-Variation Policy (**`DEC-A1`–`DEC-A6`**) and `cardBridge.ts:134` `isActive` filtering (**`DEC-F2`**) are applied together!

### Stage A — Minimum Repair to Recognize `RARE` Correctly (`3` Production Files)

*(Unblocks valid `RARE` Characters cleanly through engine validation and archive bridge without modifying UI screens or deck builders yet.)*

| File | Function / Structure Affected | Exact Change Required | What Must Remain Unchanged |
| :--- | :--- | :--- | :--- |
| **1. `src/engine/card_importer.ts`** | `CardRarity`, `ImportedCardPayload`, `VALID_RARITIES`, `validateImportedCard()` (`L28-33,48-70,82,139-140,356-415`) | Accept canonical modern `'COMMON' \| 'UNCOMMON' \| 'RARE' \| 'SUPERVISOR'` cleanly alongside legacy aliases (`STUDENT_WORKER→COMMON`, `SHIFT_LEAD→UNCOMMON`, `DEPARTMENT_CHAIR→RARE`, `DEANS_LIST→RARE` with warnings); evaluate `isSupervisorFlag = Boolean(payload.isSupervisor \|\| rawSubtype === 'SUPERVISOR' \|\| rarity === 'SUPERVISOR')`; add typed `isSupervisor?`, `isWorkStudy?`, `subtype?` to `ImportedCardPayload`; validate `FACULTY` + `WORK_STUDY`/`SUPERVISOR` exclusivity; copy `isSupervisor` onto output `CardDefinition`. | Pure TypeScript isolation (0 UI imports); all Trigger/Effect/TargetFilter rules (`VALID_TRIGGERS`, `VALID_EFFECTS`, `VALID_TARGET_FILTERS`); `SUPERVISOR + WORK_STUDY` rejection; `ABILITIES` behavior. |
| **2. `src/ui/archive/cardCompatibilityValidator.ts`** | `validate()`, `normalizeRarity()` (`L270-377,439-448`) | Delete `'RARE' → 'SUPERVISOR'` mapping (`L442`); normalize `card.rarity` through canonical rarity mapper keeping `'RARE' → 'RARE'`; compute `isSupervisor` from `card.rarity === 'SUPERVISOR' \|\| (card as any).isSupervisor \|\| rawSubtype === 'SUPERVISOR'` (removing fragile `displayName.includes('supervisor')` heuristic at `L299`); pass explicit `isSupervisor`, `isWorkStudy`, `subtype`, and modern `rarity` into `validateImportedCard()`. | Built-in `BUILT_IN_CARD_IDS` list (`L50-95`); keyword parsing (`guard`, `rush`, `first responder`, `infiltration`); draft completeness rules; all ability resolution logic. |
| **3. `src/engine/state.ts`** | `CardDefinition` (`L36-60`), `CardInstance` (`L130-150`), `instantiateCard()` (`L470-510`) | Add optional `isSupervisor?: boolean` to `CardDefinition` & `CardInstance` and copy `def.isSupervisor` in `instantiateCard()` alongside existing `isWorkStudy`, `subtype`, `rarity`. | All combat stats, `reapplyPropertyDescriptors`, `recalculateKeywords`, `recalculateCharacterStats`, Stage 7 buffers/HOLD flags. |

### Stage B — Broader Schema Alignment Preserving Rarity & Classification End-to-End (`+8` Production Files = `11` Total Across A+B)

*(Ensures created `FACULTY`/`WORK_STUDY`/`RARE` cards don't get overwritten in the Creation Modal, keeps `RARE`/`UNCOMMON`/Department visible on the live battlefield, and unifies Supervisor/classification handling everywhere.)*

| File | Function / Structure Affected | Exact Change Required | What Must Remain Unchanged |
| :--- | :--- | :--- | :--- |
| **4. `src/ui/archive/types.ts`** | `PlayableCardDefinition` (`L136-163`) | Add typed optional fields `subtype?: 'WORK_STUDY' \| 'FACULTY' \| 'SUPERVISOR'`, `isWorkStudy?: boolean`, `isSupervisor?: boolean`. | `HistoricalCardArchive`, IndexedDB store schema (`DB_VERSION`), asset provenance fields. |
| **5. `src/ui/types.ts`** | `GameViewCard` (`L21-53`) | Add typed optional fields `subtype?: 'WORK_STUDY' \| 'FACULTY' \| 'SUPERVISOR'`, `isWorkStudy?: boolean`, `isSupervisor?: boolean`. | Existing UI layout fields, stat medallion aliases (`efficiency`/`stamina`), visual themes. |
| **6. `src/ui/archive/CreatePlayableCardModal.tsx`** | State + `<select>` UI + `handleSubmit()` (`L51-109,167-194,280-360`) | Replace hardcoded `isWorkStudyCharacter` (`L167-168,193`) & `'supervisor'` name substring heuristic with an explicit Character Classification selector (`Work Study`, `Faculty`, `Supervisor`) synced smoothly with `rarity === 'SUPERVISOR'`; persist clean `subtype`, `isWorkStudy`, `isSupervisor` booleans (`0` silent `FACULTY` overwrites!). *(Coordinate with `DEC-E1`.)* | Ability catalog `<select>` (`ALL_OFFICIAL_ABILITIES_CATALOG`), `CAFFINE!!!!!` free-text mechanism (`TIMS` unaffected unless `DEC-B3`), artwork crop editor, archive storage API. |
| **7. `src/ui/archive/cardBridge.ts`** | `convertPlayableToGameViewCard()` (`L250-275`), `convertBuiltInToEngineCardDefinition()` (`L339-356`), `getImportedCards()` (`L134`) | Propagate `subtype`, `isWorkStudy`, `isSupervisor` onto `GameViewCard` in `convertPlayableToGameViewCard()`. Conditionally align `convertBuiltInToEngineCardDefinition()` `isWorkStudy` (`DEC-E2`) & `getImportedCards()` `isActive !== false` (`DEC-F2`). | `BUILT_IN_CARD_IDS` reservation, artwork lease reference counting, clone immutability. |
| **8. `src/ui/archive/matchBridge.ts`** | `validateRosterForMatch()` (`L210,251,1035`), `convertInstanceToGameView()` (`L403,453-454`), decision cards (`L631,812,863`) | Replace `L453` `rarity: isSupervisor ? 'SUPERVISOR' : 'COMMON'` with real `def?.rarity \|\| playable?.rarity \|\| builtIn?.rarity \|\| 'COMMON'`; resolve real `department` cleanly via `bridge.getCard()` lookup when `def.department` absent (`L454`); check `isSupervisorCard(def)` instead of `dave_maestro`/`maya_warden` hardcode (`L403`); preserve real source rarity on decision modal source cards where resolved (`L626-642`). | Deck legality rules (`30` cards, `max 2`, `max 1` Sup), pending decision queues, combat visual state fields. |
| **9. `src/ui/screens/DeckBuilderScreen.tsx`** | `addCardToDeck()`, card grid rendering (`L487,506,712`) | Replace `card.rarity === 'SUPERVISOR'` with shared `isSupervisorCard(card)` check (`isSupervisor \|\| subtype === 'SUPERVISOR' \|\| rarity === 'SUPERVISOR'`). | 30-card limit, 2-copy per `playableCardId` rule (unless `DEC-A1` asks for `archiveId` grouping). |
| **10. `src/ui/archive/savedDeckService.ts`** | `resolveDeck()` (`L407`) | Replace `card.rarity === 'SUPERVISOR'` with shared `isSupervisorCard(card)`. | Non-destructive missing-card JSON retention (`L411`), `localStorage` backup & `Random 1`. |
| **11. `src/ui/archive/aiDeckBuilder.ts`** | `constructDeck()` (`L207-208`) | Replace `c.rarity === 'SUPERVISOR'` with shared `isSupervisorCard(card)`. | Deterministic Mulberry32 PRNG, 6-tier difficulty heuristics, card scoring. |

### Stage C — Optional Non-Blocking UI Polish (`4` Optional Files — Not Required to Solve Defect)

| File | Optional Improvement | Why Deferred From Core Repair |
| :--- | :--- | :--- |
| `src/ui/components/CardView.tsx` | Update `getCardTypeDisplayName` (`L115`) to display `'Supervisor'` / `'Faculty'` / `'Work Study'` accurately based on classification instead of `'Work Study'` on all `CHARACTER`s. | Pure visual badge improvement; Supervisor gold frame already distinguishes Supervisors visually today. |
| `src/ui/archive/ArchiveCardDetailModal.tsx` | Display read-only `VALID_PLAYABLE` vs `INVALID_INCOMPATIBLE` validation badge & error text on linked variations so broken cards are never silently missing from Collection. | Helpful curator UX diagnostic, not required for runtime repair. |
| `src/ui/screens/CommandCenterScreen.tsx` | Optionally modernize `DEMO_CARDS` (`L50-152`) from legacy `'STUDENT_WORKER'`..`'DEANS_LIST'` to `'COMMON'`..`'SUPERVISOR'`. | Legacy alias support in Stage A keeps `DEMO_CARDS` 100% compatible without touching this file. |
| `src/ui/archive/cardAccessors.ts` | Add non-mutating classification defaults inside `normalizePlayableDefinition()` (`L138`) when saving/reading legacy objects. | Validator & bridge runtime checks already handle missing optional fields cleanly. |

---

## 5. ROLLBACK STRATEGY & STAGE 9 DEPENDENCY GATES

1. **Pre-Implementation Requirements (Mandatory Protocol):**
   - Take full filesystem backup in `/tmp/booking_wars_stage9c_pre_backup_<timestamp>/` before touching any file.
   - Collect the read-only pre-implementation DB evidence (`playableCardId`, `isWorkStudy`, `subtype`, `isSupervisor`, and raw error arrays for the `10` blocked `RARE` records + full saved-deck scan) so every repair claim is verified before vs. after.
2. **Critical Ordering Dependencies:**
   - Must resolve **`DEC-A1`–`DEC-A6`** (Multi-Variation Policy) and **`DEC-F2`** (`cardBridge.ts:134` `isActive !== false`) **before or alongside Stage A** so unlocking `BRAIN` Var 1 (`4` copies) and `IMPOSTER MATT` Vars 1 & 2 (`4` copies) cannot compromise Deck Builder or AI pools.
   - Must coordinate **`DEC-E1`** (`CreatePlayableCardModal` UI classification selector) cleanly with **Stage B**.
   - **Independent of Set 1 Implementation (`Phase 9D`):** Stage A + Stage B can be completely tested and accepted on the **`69`-card imported baseline** *before* authoring the `31` Official Set 1 cards or retiring the legacy `22` Official cards.
3. **Instant Zero-Risk Rollback:** Because zero IndexedDB records are mutated and `PlayableCardDefinition` compatibility stays backwards-safe, reverting Stage A (`3` files) or Stage A+B (`11` files) from `/tmp/` restores the exact prior state cleanly in seconds.
