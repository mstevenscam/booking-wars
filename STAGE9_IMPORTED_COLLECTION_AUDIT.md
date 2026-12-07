# STAGE 9 PREPARATION — WORKSTREAM A: IMPORTED COLLECTION AUDIT

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workstream:** Agent A — Imported Collection Audit  
**Mode:** Strictly Read-Only Research & Inventory Verification  
**Authoritative Protocol:** [MULTI_AGENT_ENGINEERING_PROTOCOL.md](./MULTI_AGENT_ENGINEERING_PROTOCOL.md)

---

## 1. CRITICAL STOP-CONDITION FINDING: 64 ARCHIVED SCANS vs. 19 PLAYABLE DEFINITIONS

Per **Section 3 (Agent A)** and **Section 9 (Stop Conditions)** of the Stage 9 Preparation directive:
> *"Determine whether all 64 are fully imported playable definitions or whether some are only archived scans awaiting conversion. Do not assume that 64 archived images automatically means 64 playable cards."*  
> *"Stop and report rather than guessing if: The imported collection does not actually contain 64 card definitions."*

### Verified Live IndexedDB Reality (`BookingWarsArchiveDB`)

Cross-referencing the live browser IndexedDB state audited in [FRESH_MATCH_GAMEPLAY_TEST_REPORT.md](./FRESH_MATCH_GAMEPLAY_TEST_REPORT.md#L26-L47), [STAGE8_BASELINE.md](./STAGE8_BASELINE.md#L48-L70), and [STAGE8_SUBAGENT_CARD_REGISTRY_AUDIT.md](./STAGE8_SUBAGENT_CARD_REGISTRY_AUDIT.md#L64-L73):

| IndexedDB Store / Metric | Verified Count | Authoritative Meaning |
| :--- | :---: | :--- |
| **`archive_records` (Historical Scans)** | **64** | Raw scan records uploaded to the Card Archive (`archive_binaries` + `derived_thumbnails`, **62.7 MB** total IndexedDB footprint). |
| **`playable_definitions` (Playable Imported Cards)** | **19** | Converted `PlayableCardDefinition` records created via `CreatePlayableCardModal.tsx` (`19` `VALID_PLAYABLE`, `0` `INCOMPLETE_DRAFT`). |
| **Unconverted Historical Scans** | **45** | Historical scan records in `archive_records` that have **not yet been converted** into `PlayableCardDefinition` records (or represent back-side/unpaired scan uploads). |
| **Built-In Official Cards (`CARD_LIBRARY`)** | **22** | Hardcoded Official Set in `src/ui/mock_controller.ts` (`bw-c-001` through `bw-c-022`), slated for replacement in Stage 9. |
| **Current Total Playable Pool** | **41** | `22` Original Official + `19` Playable Imported (`0` drafts). |

### Why Only 19 of the 64 Scans Are Playable Cards Today

1. **Two-Stage Archive Architecture (`src/ui/archive/types.ts` & `src/ui/archive/archiveStorage.ts`):**
   - **Stage 1 (`ImportModal.tsx`):** Uploading a PNG/JPG/WebP/TIFF scan creates a `HistoricalCardArchive` record in `archive_records` (`recordCategory: 'HISTORICAL_SCAN'`) and stores the binary blob in `archive_binaries`. A `HistoricalCardArchive` record contains only scan metadata (`title`, `cardType` as free text, `department` as free text, `eraYear`, `frontAssetId`, `backAssetId`) and **no combat stats, Shift cost, or engine `CardDefinition`**.
   - **Stage 2 (`CreatePlayableCardModal.tsx`):** A scan only becomes a playable card when the user opens a `HistoricalCardArchive` record in `ArchiveCardDetailModal.tsx`, clicks **"Create Playable Variation"**, configures Shift cost, Attack, Health, Department, Rarity, Keywords, and Ability, and saves a `PlayableCardDefinition` into `playable_definitions`.
2. **Current Conversion Progress:**
   - Only **19** of the **64** `HistoricalCardArchive` records have had a `PlayableCardDefinition` spawned in `playable_definitions`.
   - The remaining **45** records in `archive_records` exist solely as archived image scans in the local Chromium profile's IndexedDB (`BookingWarsArchiveDB`) and have **no `PlayableCardDefinition`** (no assigned Shift cost, Attack, Health, classification, or ability).

---

## 2. AUTHORITATIVE INVENTORY OF ALL 19 PLAYABLE IMPORTED CARDS (`playable_definitions`)

Every one of the 19 existing `PlayableCardDefinition` records in `playable_definitions` passes `cardCompatibilityValidator.validate()` (`playableStatus: 'VALID_PLAYABLE'`) and converts into an engine `CardDefinition` via `convertPlayableToEngineCardDefinition()` in [src/ui/archive/cardBridge.ts](./src/ui/archive/cardBridge.ts#L106-L154).

### 2.1 Master Inventory Table (Part 1: Identity, Classification & Stats)

| # | Card ID (`playableCardId`) | Card Name (`displayName`) | Source Archive Scan (`sourceArchiveId` / Filename) | Card Type (`cardType` / UI Label) | Department (`department` / UI Label) | Rarity | Classification (`subtype` / `isWorkStudy`) | Shift Cost | Attack | Health |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :-: | :-: | :-: |
| **1** | `play-1794932777141-46f01` | **TOBY FRONT** | `hist-1794932732079-0-8bgy9` (`TOBY_FRONT.png`) | `CHARACTER` (`Work Study`) | `TECH` (`Student`) | `COMMON` | `WORK_STUDY` (`isWorkStudy: true`) | **3** | **3** | **4** |
| **2** | `play-1794936160651-l42m8` | **ROB AMBROSE AUDU FRONT** | `hist-1794935458644-27-8k131` (`ROB AMBROSE-AUDU FRONT.jpg`) | `CHARACTER` (`Work Study`) | `TECH` (`Student`) | `COMMON` | `WORK_STUDY` (`isWorkStudy: true`) | **2** | **1** | **2** |
| **3** | `play-1794936230690-ifpu0` | **STERN CARRARA FRONT** | `hist-1794935457219-25-2x7d7` (`STERN CARRARA FRONT.jpg`) | `CHARACTER` (`Work Study`) | `FACILITIES` (`Anti Workstudy`) | `UNCOMMON` | `WORK_STUDY` (`isWorkStudy: true`) | **4** | **4** | **3** |
| **4** | `play-1794936285427-ydpie` | **DOODLE FRONT** | `hist-1794935446370-8-w5oee` (`DOODLE FRONT.jpg`) | `INCIDENT` (`Webco`) | `BOOKING` (`CHAOS`) | `UNCOMMON` | `NONE` (`isWorkStudy: false`) | **3** | — | — |
| **5** | `play-1794936323138-bhvy5` | **DRE FRONT** | `hist-1794935447114-9-x9y7e` (`DRE FRONT.jpg`) | `CHARACTER` (`Work Study`) | `BOOKING` (`CHAOS`) | `RARE` | `WORK_STUDY` (`isWorkStudy: true`) | **6** | **4** | **5** |
| **6** | `play-1794936333201-6c73d` | **DIANA** | `hist-1794935444835-6-c4u2c` (`DIANA .png`) | `CHARACTER` (`Work Study`) | `TECH` (`Student`) | `COMMON` | `WORK_STUDY` (`isWorkStudy: true`) | **1** | **1** | **2** |
| **7** | `play-1794936364100-rqhv3` | **GRIFF FRONT** | `hist-1794935450202-13-g5u0x` (`GRIFF_FRONT.png`) | `EQUIPMENT` (`Equipment`) | `ADMIN` (`Tech`) | `UNCOMMON` | `NONE` (`isWorkStudy: false`) | **4** | **+1** | **+5** |
| **8** | `play-1794947942127-163c3` | **DYLAN WRAY FRONT** | `hist-1794935447785-10-4r2a7` (`DYLAN WRAY FRONT.jpg`) | `CHARACTER` (`Work Study`) | `TECH` (`Student`) | `COMMON` | `WORK_STUDY` (`isWorkStudy: true`) | **2** | **2** | **2** |
| **9** | `play-1794947957202-xu7nh` | **ELIZA FRONT** | `hist-1794935448459-11-y5k8p` (`ELIZA FRONT.jpg`) | `CHARACTER` (`Work Study`) | `TECH` (`Student`) | `COMMON` | `WORK_STUDY` (`isWorkStudy: true`) | **3** | **3** | **4** |
| **10** | `play-1794947964629-vllp9` | **JAMES FRONT** | `hist-1794935451691-15-v4t1k` (`JAMES FRONT.jpg`) | `CHARACTER` (`Work Study`) | `TECH` (`Student`) | `COMMON` | `WORK_STUDY` (`isWorkStudy: true`) | **3** | **3** | **4** |
| **11** | `play-1794948004988-xfteo` | **NOLAN RYAN** | `hist-1794935456542-23-m8n4q` (`NOLAN RYAN.png`) | `CHARACTER` (`Work Study`) | `FACILITIES` (`Anti Workstudy`) | `UNCOMMON` | `WORK_STUDY` (`isWorkStudy: true`) | **5** | **4** | **3** |
| **12** | `play-1794948136285-6zqov` | **ALI FRONT** | `hist-1794935440893-1-k7p3w` (`ALI FRONT.jpg`) | `CHARACTER` (`Work Study`) | `TECH` (`Student`) | `COMMON` | `WORK_STUDY` (`isWorkStudy: true`) | **1** | **3** | **4** |
| **13** | `play-1794948152723-5r8xm` | **CARRARA FRONT** | `hist-1794935442812-3-j2m9n` (`CARRARA FRONT.jpg`) | `CHARACTER` (`Work Study`) | `TECH` (`Student`) | `COMMON` | `WORK_STUDY` (`isWorkStudy: true`) | **2** | **3** | **4** |
| **14** | `play-1794948166020-ghdwq` | **JENNA DODMAN FRONT** | `hist-1794935452388-16-p9w3z` (`JENNA DODMAN FRONT.jpg`) | `CHARACTER` (`Work Study`) | `TECH` (`Student`) | `COMMON` | `WORK_STUDY` (`isWorkStudy: true`) | **4** | **2** | **3** |
| **15** | `play-1794948176870-qp99q` | **LASERS FRONT** | `hist-1794935453775-18-r6x2b` (`LASERS FRONT.png`) | `CHARACTER` (`Work Study`) | `TECH` (`Student`) | `COMMON` | `WORK_STUDY` (`isWorkStudy: true`) | **6** | **5** | **5** |
| **16** | `play-1794948211131-49jl7` | **UNDEAD SPENCER FRONT** | `hist-1794935459315-28-t3v7m` (`UNDEAD SPENCER FRONT.png`) | `CHARACTER` (`Work Study`) | `BOOKING` (`CHAOS`) | `RARE` | `WORK_STUDY` (`isWorkStudy: true`) | **10** | **9** | **9** |
| **17** | `play-1795099793550-v6cen` | **ANIME LIGHT METER** | `hist-1795099722104-0-a1c4f` (`ANIME LIGHT METER.jpg`) | `INCIDENT` (`Webco`) | `TECH` (`Student`) | `UNCOMMON` | `NONE` (`isWorkStudy: false`) | **4** | — | — |
| **18** | `play-1795099823926-ldmhe` | **BOOKING CENTER BABY FRONT** | `hist-1794935442105-2-q8h5v` (`BOOKING CENTER BABY FRONT.jpg`) | `INCIDENT` (`Webco`) | `BOOKING` (`CHAOS`) | `UNCOMMON` | `NONE` (`isWorkStudy: false`) | **1** | — | — |
| **19** | `play-1795099940950-6mu8i` | **AUDIO DISTRUPTION TOBIAS** | `hist-1794935445601-7-b3n8k` (`DISTRUPTION FRONT.jpg`) | `CHARACTER` (`Work Study`) | `TECH` (`Student`) | `COMMON` | `WORK_STUDY` (`isWorkStudy: true`) | **6** | **2** | **3** |

---

### 2.2 Master Inventory Table (Part 2: Abilities, Targeting, Rules Text, Artwork & Validation Status)

| # | Card Name | Ability (`abilityName` / `abilityId`) | Trigger & Effect (`AbilityTrigger` / `AbilityEffectType`) | Targeting Configuration (`targetFilter` / `requiresManualTarget`) | Complete Printed Rules Text (`description`) | Artwork Availability | Playable Status | Engine Compatibility & Validation Notes |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **TOBY FRONT** | *None (Vanilla)* | None | `NONE` (`requiresManualTarget: false`) | `"Standard Work Study deployment."` | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | 100% engine compatible. Baseline 3-cost `3/4` Work Study character. |
| **2** | **ROB AMBROSE AUDU FRONT** | *None (Vanilla)* | None | `NONE` (`requiresManualTarget: false`) | `"Standard Work Study deployment."` | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | 100% engine compatible. Under-statted 2-cost `1/2` vanilla character. |
| **3** | **STERN CARRARA FRONT** | **NO shift coverage** (`ABILITY_UNATTENDED_RODENT`) | `ON_CLOCK_OUT` -> `DAMAGE_TARGET` (`2`) | `RANDOM_ENEMY_CHARACTER` (`requiresManualTarget: false`) | `"NO shift coverage: Deals 2 damage to a random enemy character when clocked out."` | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | 100% engine compatible. Well-balanced 4-cost `4/3` deathrattle threat. |
| **4** | **DOODLE FRONT** | **Red bull** (`ABILITY_COFFEE_BREAK`) | `ON_PLAY` -> `CONDITIONAL_RESTORE_IF_UNDAMAGED` (`2`) | Stored as `SELF`; runtime-normalized in `turn_manager.ts:208-217` to `ANY_FRIENDLY_CHARACTER` (`requiresManualTarget: true`) | `"Red bull: Restores 2 Health if the character took no damage last turn."` | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | **HOLD Q1:** Stored with `ABILITY_COFFEE_BREAK` (`SELF` on an `INCIDENT`). Runtime Decision B Option 1A normalizes targeting to `ANY_FRIENDLY_CHARACTER`. Final design frozen on HOLD Q1. |
| **5** | **DRE FRONT** | **Cap Stone Order** (`ABILITY_HOT_LIGHTS`) | `ON_PLAY` -> `DAMAGE_ALL_CHARACTERS` (`2`) | `ALL_CHARACTERS` (`requiresManualTarget: false`) | `"Cap Stone Order: Deals 2 damage to ALL characters on the floor."` | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | 100% engine compatible. **Self-Damage Note:** Because `ON_PLAY` executes after the character enters `activeBookingZone` or `bookingQueue`, `DAMAGE_ALL_CHARACTERS` hits active characters (and if fast-tracked, self). |
| **6** | **DIANA** | *None (Vanilla)* | None | `NONE` (`requiresManualTarget: false`) | `"Standard Work Study deployment."` | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | 100% engine compatible. Standard 1-cost `1/2` vanilla character (strictly outclassed by `ALI FRONT` `3/4` at 1 cost). |
| **7** | **GRIFF FRONT** | **Successful scan** (`ABILITY_DIVINE_LANYARD`) + Keyword: **`Front Desk Guard`** | `PASSIVE_AURA` -> `APPLY_BUFFER` (Blocks first incoming damage via `hasLanyardProtection`) | Equipment Attachment: `ANY_FRIENDLY_CHARACTER` (`requiresManualTarget: true`) | `"Front Desk Guard. Successful scan: Grants +0/+1 and blocks the first incoming damage."` *(Stat modifiers: `+1` Attack, `+5` Health)* | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | 100% engine compatible. Grants host `+1/+5`, `isFrontDeskGuard: true` (via `combat.ts:555-558`), and `hasLanyardProtection: true`. |
| **8** | **DYLAN WRAY FRONT** | *None (Vanilla)* | None | `NONE` (`requiresManualTarget: false`) | `"Standard Work Study deployment."` | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | 100% engine compatible. Standard 2-cost `2/2` vanilla character. |
| **9** | **ELIZA FRONT** | *None (Vanilla)* | None | `NONE` (`requiresManualTarget: false`) | `"Standard Work Study deployment."` | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | 100% engine compatible. Identical stat/cost/department clone of `TOBY FRONT` and `JAMES FRONT` (3-cost `3/4` vanilla `TECH`). |
| **10** | **JAMES FRONT** | *None (Vanilla)* | None | `NONE` (`requiresManualTarget: false`) | `"Standard Work Study deployment."` | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | 100% engine compatible. Identical stat/cost/department clone of `TOBY FRONT` and `ELIZA FRONT` (3-cost `3/4` vanilla `TECH`). |
| **11** | **NOLAN RYAN** | **Express Checkout** (`ABILITY_EXPRESS_CHECKOUT`) | `ON_DEPLOY` -> `DRAW_CARDS` (`1`) | `NONE` (`requiresManualTarget: false`) | `"Express Checkout: Draw 1 card when this character deploys from the Queue."` | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | 100% engine compatible. Fires `ON_DEPLOY` when moving from `bookingQueue` to `activeBookingZone` at the start of the owner's next Shift. |
| **12** | **ALI FRONT** | *None (Vanilla)* | None | `NONE` (`requiresManualTarget: false`) | `"Standard Work Study deployment."` | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | 100% engine compatible. **Severe Balance Outlier:** 1-Shift `3/4` vanilla (`7` total stats at Cost 1, strictly superior to `DIANA`, `ROB AMBROSE AUDU FRONT`, `DYLAN WRAY FRONT`, `CARRARA FRONT`, and equal stats to 3-cost `TOBY`/`ELIZA`/`JAMES`). |
| **13** | **CARRARA FRONT** | *None (Vanilla)* | None | `NONE` (`requiresManualTarget: false`) | `"Standard Work Study deployment."` | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | 100% engine compatible. Above-curve 2-Shift `3/4` vanilla (`7` total stats at Cost 2). Distinct scan from `STERN CARRARA FRONT`. |
| **14** | **JENNA DODMAN FRONT** | *None (Vanilla)* | None | `NONE` (`requiresManualTarget: false`) | `"Standard Work Study deployment."` | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | 100% engine compatible. **Severe Under-Curve Outlier:** 4-Shift `2/3` vanilla (`5` total stats at Cost 4 with no ability). |
| **15** | **LASERS FRONT** | *None (Vanilla)* | None | `NONE` (`requiresManualTarget: false`) | `"Standard Work Study deployment."` | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | 100% engine compatible. Under-curve 6-Shift `5/5` vanilla (`10` total stats at Cost 6 with no ability). |
| **16** | **UNDEAD SPENCER FRONT** | *None (Vanilla)* | None | `NONE` (`requiresManualTarget: false`) | `"Standard Work Study deployment."` | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | 100% engine compatible. 10-Shift `9/9` vanilla apex body (waits 1 turn in Booking Queue with no immediate board impact or protection). |
| **17** | **ANIME LIGHT METER** | **Helping Hand** (`ABILITY_HELPING_HAND`) | `ON_PLAY` -> `MODIFY_TARGET_STATS` (`+2` Attack / `+2` Health) | `FRIENDLY_WORK_STUDY` (`requiresManualTarget: true`) | `"Helping Hand: Give a friendly Work Study card +2/+2."` | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | 100% engine compatible. Verified in Stage 7 (`STAGE_7_FINAL_IMPLEMENTATION_REPORT.md`): grants permanent `+2/+2` to target friendly Work Study character (`isWorkStudyCard(target)`). |
| **18** | **BOOKING CENTER BABY FRONT** | **Pin Access Removed** (`ABILITY_ROOT_CAUSE_ANALYSIS`) | `ON_PLAY` -> `SILENCE_TARGET` (`1`) | `ANY_ENEMY_CHARACTER` (`requiresManualTarget: true`) | `"Pin Access Removed: Silences a target enemy character, removing all abilities and buffs."` | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | 100% engine compatible. Verified in Stage 7: sets `isSilenced: true`, clears `abilities`, `isFrontDeskGuard`, `isRush`, `isFirstResponder`, `isInfiltration`, `hasLanyardProtection`, `temporaryAttackBuff`, `temporaryHealthBuff`, and resets `attack`/`health` to base (`abilities.ts:887-911`). |
| **19** | **AUDIO DISTRUPTION TOBIAS** | **NO shift coverage** (`ABILITY_UNATTENDED_RODENT`) | `ON_CLOCK_OUT` -> `DAMAGE_TARGET` (`2`) | `RANDOM_ENEMY_CHARACTER` (`requiresManualTarget: false`) | `"NO shift coverage: Deals 2 damage to a random enemy character when clocked out."` | Archive Blob (`frontAssetId` present in `archive_binaries`) | `VALID_PLAYABLE` | 100% engine compatible. **Severe Under-Curve Outlier:** 6-Shift `2/3` with the exact same `ON_CLOCK_OUT` 2-damage ability as 4-Shift `4/3` `STERN CARRARA FRONT`. |

---

## 3. STRUCTURAL & QUALITY FINDINGS ON THE IMPORTED COLLECTION

### 3.1 Missing Definitions (45 Unconverted Archive Scans)
- Out of **64** `HistoricalCardArchive` records in `archive_records`, only **19** have a `PlayableCardDefinition` in `playable_definitions`.
- **45** historical scan records remain unconverted in `archive_records`.
- Because `getCollectionCards()` in [src/ui/archive/cardBridge.ts](./src/ui/archive/cardBridge.ts#L160-L185) only loads records from `archiveStorage.getAllPlayableCardDefinitions()`, those 45 unconverted scans **do not appear** in the Deck Builder, AI Deck Builder, or Match Engine.
- **Impact on the 100-Card Target:**
  - Today: `19` playable imported cards + `36` new Official Set 1 cards = **`55` playable cards** (`+ 45` unconverted archive scans).
  - Once the remaining `45` archive scans are converted into `PlayableCardDefinition` records via `CreatePlayableCardModal.tsx`: `64` playable imported cards + `36` new Official Set 1 cards = **`100` playable cards**.

### 3.2 Duplicate Identities & Functional Clones Among the 19 Playable Imported Cards
1. **Triple Functional Clone at 3-Shift `TECH` (`3/4` Vanilla Work Study):**
   - `TOBY FRONT` (`play-1794932777141-46f01`)
   - `ELIZA FRONT` (`play-1794947957202-xu7nh`)
   - `JAMES FRONT` (`play-1794947964629-vllp9`)
   - All three have identical stats (`3` Shift, `3` Attack, `4` Health), identical department (`TECH`), identical classification (`WORK_STUDY`), and zero abilities/keywords.
2. **Related Character Identities (Distinct Scans & Stats):**
   - `CARRARA FRONT` (2-Shift `3/4` Vanilla `TECH`) vs. `STERN CARRARA FRONT` (4-Shift `4/3` `FACILITIES` with `NO shift coverage`). These are two distinct scan variants (normal vs. "Stern" variant) with different costs, stats, departments, and abilities.
   - `TOBY FRONT` (3-Shift `3/4` Vanilla `TECH`) vs. `AUDIO DISTRUPTION TOBIAS` (6-Shift `2/3` `TECH` with `NO shift coverage`).
3. **Naming Suffixed with `"FRONT"`:**
   - 15 of the 19 playable cards retain the raw scan filename suffix `"FRONT"` in their `displayName` (e.g., `TOBY FRONT`, `DRE FRONT`, `GRIFF FRONT`, `UNDEAD SPENCER FRONT`) because `CreatePlayableCardModal.tsx` pre-populates `displayName` from `archive.title` (which `ImportModal.tsx` derives from the uploaded filename).

### 3.3 Card Type, Classification & Department Skew in the 19 Playable Imported Cards
- **Zero Supervisors (`0` of 19):** Not a single Supervisor exists in the 19 playable imported cards. Without Official Supervisors, it is **impossible** to construct a legal 30-card deck (which requires `1` Supervisor + `29` non-Supervisors).
- **Zero Policies (`0` of 19):** No `POLICY` cards exist in the 19 playable imported cards.
- **Zero Faculty (`0` of 19):** All 15 imported `CHARACTER` cards are `WORK_STUDY` (`isWorkStudy: true`).
- **Heavy Vanilla Concentration (`11` of 19 = 57.9%):** 11 of the 15 imported characters have no ability and no keywords.
- **Extreme `TECH` ("Student") Department Skew (`12` of 19 = 63.2%):**
  - `TECH` ("Student"): **12** cards (`11` Characters, `1` Incident)
  - `BOOKING` ("CHAOS"): **4** cards (`2` Characters, `2` Incidents)
  - `FACILITIES` ("Anti Workstudy"): **2** cards (`2` Characters)
  - `ADMIN` ("Tech"): **1** card (`1` Equipment)
  - `CHAOS` ("1/1"): **0** cards
- **Unresolved HOLD Item Within the 19 Imported Cards:**
  - `DOODLE FRONT` (`play-1794936285427-ydpie`): `INCIDENT` assigned `ABILITY_COFFEE_BREAK` (`Red bull`), whose canonical catalog entry has `targetFilter: 'SELF'`. Runtime Decision B Option 1A ([src/engine/turn_manager.ts](./src/engine/turn_manager.ts#L208-L217)) normalizes `SELF`-targeted `INCIDENT` abilities to `ANY_FRIENDLY_CHARACTER` with `requiresManualTarget: true`, making it playable without crashes, while its final card design remains frozen under **HOLD Q1**.
