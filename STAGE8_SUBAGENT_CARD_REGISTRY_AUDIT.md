# BOOKING WARS — STAGE 8 SUBAGENT CARD REGISTRY & DATA INTEGRITY AUDIT (`STAGE8_SUBAGENT_CARD_REGISTRY_AUDIT.md`)

**Agent:** `@inv-card-registry` (Independent Read-Only Investigation Agent — Assignment B: Master Card Registry and Data Integrity)  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Audit Date:** 2026-11-23  
**Access Mode:** STRICTLY READ-ONLY (Zero existing project files modified)

---

## 1. Investigation Scope

This audit conducts an independent, read-only inventory and cross-layer data integrity verification of all **41 currently playable cards** in **BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE**:
- **22 Official Built-In Cards** defined in `CARD_LIBRARY` (`src/ui/mock_controller.ts`, IDs `bw-c-001` through `bw-c-022`).
- **19 Imported Physical Archive Cards** stored in live IndexedDB (`BookingWarsArchiveDB` -> `playable_definitions`, linked to `archive_records` and `archive_binaries`, IDs `play-...`), including the 19th imported card `ANIME LIGHT METER` (`play-1795099793550-v6cen`).
- **0 Additional User-Created Draft Cards** (`INCOMPLETE_DRAFT` = `0`).

The audit compares and cross-checks:
1. Collection inventory counts (`22` Official + `19` Imported + `0` Drafts = `41` playable cards).
2. Card identifiers (`id`, `templateId`, `playableCardId`), titles, and reservation sets (`BUILT_IN_CARD_IDS`, `RESERVED_SYSTEM_IDS`).
3. Card types (`CHARACTER`, `EQUIPMENT`, `INCIDENT`, `POLICY`), subtypes (`SUPERVISOR`, `FACULTY`, `WORK_STUDY`), rarities, departments, and UI display mappings (`getDepartmentDisplayName`, `getCardTypeDisplayName`).
4. Stats (`attack`/`efficiency`, `health`/`stamina`, `maxHealth`/`maxStamina`, `staminaBuffer`, `isBuffered`) and `shiftCost`/`baseCost` across UI definitions, bridge adapters, and engine `CardInstance` instantiation.
5. Card definitions/templates (`CardDefinition`, `BaseCardTemplate`) and ability catalog resolution (`CANONICAL_ABILITY_CATALOG`, `OFFICIAL_ABILITIES_CATALOG`).
6. Artwork registry entries (`OFFICIAL_CARD_ARTWORK` in `src/ui/archive/cardArtworkRegistry.ts`) versus physical files on disk in `public/assets/cards/art/`.
7. Official versus imported conversion pipelines (`convertBuiltInToEngineCardDefinition` vs. `CardCompatibilityValidator.validate` + `validateImportedCard`).
8. Duplicate IDs, duplicate titles/ability names, missing definitions, missing artwork files, stale references, mismatched card types, and differences between printed card text/stats and engine implementation (explicitly flagging frozen `HOLD` items without deciding or altering them).

---

## 2. Files and Directories Inspected

| File / Directory | Purpose / Layer Inspected |
| :--- | :--- |
| [MULTI_AGENT_ENGINEERING_PROTOCOL.md](file:///Users/stevensm/antigravity/Booking-Wars/MULTI_AGENT_ENGINEERING_PROTOCOL.md) | Canonical project engineering rules, read-only investigation mandate, and architectural boundaries. |
| [src/ui/mock_controller.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L13-L790) | Authoritative `CARD_LIBRARY` (22 Official cards `bw-c-001`..`bw-c-022`), demo state (`createInitialDemoState`), and mock controller logic. |
| [src/ui/archive/cardBridge.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardBridge.ts#L1-L575) | Unified catalog builder (`getBuiltInCards`, `getImportedCards`, `getCollectionCards`), `convertPlayableToGameViewCard`, `convertBuiltInToEngineCardDefinition`, and `getDiagnostics`. |
| [src/ui/archive/cardCompatibilityValidator.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardCompatibilityValidator.ts#L1-L452) | `BUILT_IN_CARD_IDS` (44 entries), `RESERVED_SYSTEM_IDS` (8 entries), `validate()`, `validateWithStorage()`, Work Study classification rules, and rarity normalization. |
| [src/ui/archive/cardArtworkRegistry.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L1-L110) | `OFFICIAL_CARD_ARTWORK` dictionary (55 keys mapping to 22 `/assets/cards/art/*.jpg` paths) and `resolveCardArtwork()`. |
| [src/ui/archive/savedDeckService.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/savedDeckService.ts#L107-L134) | `createDefaultStarterDeck()` (`starter_deck_av_crew`, 30-card official starter roster). |
| [src/engine/state.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/state.ts#L36-L567) | `CardDefinition`, `BaseCardTemplate`, `CardInstance`, `instantiateCard()`, `CANONICAL_CARD_REGISTRY`, and `recalculateCharacterStats()`. |
| [src/engine/abilities.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/abilities.ts#L192-L1160) | `CANONICAL_ABILITY_CATALOG` (34 canonical abilities), `OFFICIAL_ABILITIES_CATALOG`, and `isWorkStudyCard()`. |
| [src/engine/card_importer.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/card_importer.ts#L1-L425) | `validateImportedCard()`, stat/cost bounds (`shiftCost: 0..10`, `attack: 0..12`, `health: 1..15`), and subtype conflict validation. |
| [src/engine/turn_manager.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/turn_manager.ts#L196-L220) | `normalizeIncidentSteps()` (including Decision B Option 1A `SELF -> ANY_FRIENDLY_CHARACTER` normalization for `ABILITY_COFFEE_BREAK`). |
| [src/ui/components/CardView.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardView.tsx#L60-L427) | `getDepartmentDisplayName()`, `getCardTypeDisplayName()`, `getIconComponent()`, artwork fallback rendering, and stat/buffer medallions. |
| `public/assets/cards/art/` | Physical directory on disk containing 12 `.jpg` illustration assets. |
| [CARD_GAMEPLAY_VERIFICATION_MATRIX.md](file:///Users/stevensm/antigravity/Booking-Wars/CARD_GAMEPLAY_VERIFICATION_MATRIX.md), [STAGE_7_CARD_MECHANICS_AUDIT.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE_7_CARD_MECHANICS_AUDIT.md), [STAGE8_BASELINE.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE8_BASELINE.md), and `pass_ab_facts.md` | Live IndexedDB inventory documentation for the 19 imported physical archive cards and verified Stage 7 / Phase 6 / Pass A & B state. |

---

## 3. Methods Used

1. **Direct Source-Tree Static & Trace Analysis:** Read the complete implementations of `mock_controller.ts`, `cardBridge.ts`, `cardCompatibilityValidator.ts`, `cardArtworkRegistry.ts`, `state.ts`, `abilities.ts`, `card_importer.ts`, `turn_manager.ts`, `savedDeckService.ts`, and `CardView.tsx`.
2. **Pipeline Transformation Tracing:** Traced every Official card from `CARD_LIBRARY` -> `cardBridge.convertBuiltInToEngineCardDefinition()` -> `state.instantiateCard()` -> `recalculateCharacterStats()`, and every Imported card from `PlayableCardDefinition` (IndexedDB) -> `cardCompatibilityValidator.validate()` -> `card_importer.validateImportedCard()` -> `cardBridge.convertPlayableToGameViewCard()` & `convertPlayableToEngineCardDefinition()`.
3. **Filesystem Asset Verification:** Listed `/Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/` via `ls -la` and cross-checked every target filename referenced in `OFFICIAL_CARD_ARTWORK` (`cardArtworkRegistry.ts:25-89`) against actual files on disk.
4. **Cross-Report Live IndexedDB Reconciliation:** Cross-referenced all 19 imported physical card records (`playableCardId`, `displayName`, `sourceScan`, `cardType`, `rarity`, `department`, `shiftCost`, `attack`/`health`, `abilityId`/`abilityName`, `equipmentBonus`) across `STAGE_7_CARD_MECHANICS_AUDIT.md`, `CARD_GAMEPLAY_VERIFICATION_MATRIX.md`, `STAGE8_BASELINE.md`, and `pass_ab_facts.md`.

---

## 4. Findings Supported by Specific Evidence

### 4.1 Collection Inventory & Source Breakdown
- **Official Built-In Cards (`CARD_LIBRARY` in [mock_controller.ts:13-439](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L13-L439)):** **22 cards**
  - `CHARACTER`: **11** (`2` `SUPERVISOR`, `1` `FACULTY`, `8` `WORK_STUDY`)
  - `INCIDENT`: **5**
  - `EQUIPMENT`: **4**
  - `POLICY`: **2**
- **Imported Physical Cards (Live IndexedDB `BookingWarsArchiveDB` `playable_definitions`):** **19 cards** (backed by 64 historical scan records, 62.7 MB IndexedDB footprint)
  - `CHARACTER`: **15** (all `15` classified as `isWorkStudy: true, subtype: 'WORK_STUDY'` via [cardCompatibilityValidator.ts:351-355](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardCompatibilityValidator.ts#L351-L355))
  - `INCIDENT`: **3** (`DOODLE FRONT`, `ANIME LIGHT METER`, `BOOKING CENTER BABY FRONT`)
  - `EQUIPMENT`: **1** (`GRIFF FRONT`)
  - `POLICY`: **0**
- **User-Created Incomplete Drafts (`INCOMPLETE_DRAFT`):** **0 cards**
- **Combined Playable Collection Total:** **41 cards** (`26` Characters, `8` Incidents, `5` Equipment, `2` Policies).

---

### 4.2 UI Display Name Mappings ([CardView.tsx:91-110](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardView.tsx#L91-L110))

`CardView.tsx` maps internal `Department` and `CardType` enums to nostalgic Humber Booking Centre physical card terminology:

| Internal `Department` | `getDepartmentDisplayName(dept)` Output | Color Theme (`getDepartmentColor`) |
| :--- | :--- | :--- |
| `'TECH'` | **`'Student'`** | Amber (`text-amber-400`) |
| `'ADMIN'` | **`'Tech'`** | Rose (`text-rose-400`) |
| `'FACILITIES'` | **`'Anti Workstudy'`** | Emerald (`text-emerald-400`) |
| `'BOOKING'` | **`'CHAOS'`** | Cyan (`text-cyan-400`) |
| `'CHAOS'` | **`'1/1'`** | Purple (`text-purple-400`) |

| Internal `CardType` | `getCardTypeDisplayName(cardType)` Output | Footer Banner in `CardView.tsx` |
| :--- | :--- | :--- |
| `'CHARACTER'` | **`'Work Study'`** *(shown unconditionally on header, even for Supervisors and Faculty)* | Attack & Health Stat Medallions |
| `'INCIDENT'` | **`'Webco'`** (or `'Webco (spell)'` when `includeSpellHint=true`) | `DISRUPTIVE INCIDENT` |
| `'EQUIPMENT'` | **`'Equipment'`** | `GEAR ATTACHMENT` |
| `'POLICY'` | **`'Policy'`** | `ADMINISTRATIVE DIRECTIVE` |

---

### 4.3 Master 41-Card Registry Table (22 Official + 19 Imported)

#### Part A: 22 Official Built-In Cards ([src/ui/mock_controller.ts:13-439](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L13-L439))

| # | `id` | `templateId` | Title (`name`) | `cardType` / Engine `subtype` | Rarity / Internal Dept (`UI Label`) | Shift Cost | Stats (`Atk/HP`, `MaxHP`, `Buf`) | Ability Name & Engine Catalog ID | Artwork Path & Disk Status | Integrity & Engine vs. Printed Status |
| :---: | :--- | :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| 1 | `bw-c-001` | `dave_maestro` | **Dave, Patch Bay Maestro** | `CHARACTER` / `SUPERVISOR` (`isWorkStudy: false`) | `SUPERVISOR` / `TECH` (`Student`) | 4 | `4/5` (`max: 5`, `buf: +2`) | `Gaffer Tape Patch` -> `ABILITY_GAFFER_TAPE_PATCH` (`ON_DEPLOY`, `HEAL_STAMINA: 3`, `ANY_FRIENDLY_CHARACTER`) | `/assets/cards/art/dave_maestro.jpg` (**ON DISK**) | **Verified (Decision C1):** `staminaBuffer: 2` preserved (`maxStamina: 7`, `temporaryStaminaBuffer: 2`). **HOLD (Q8):** Keyword `Rapid Solder` unmapped/frozen. |
| 2 | `bw-c-002` | `sarah_cable` | **Sarah, Cable Wrangler** | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `COMMON` / `TECH` (`Student`) | 2 | `3/4` (`max: 4`) | `Fast Track` -> `ABILITY_FAST_TRACK` (`ON_DEPLOY`, `DISRUPT_QUEUE: -1`, `ALL_FRIENDLY_QUEUE`) | `/assets/cards/art/sarah_cable.jpg` (**ON DISK**) | **Verified:** Decrements friendly queue tickets by 1. **HOLD (E-28):** Tickets reaching `0` deploy at next `SHIFT_START`, not immediately in Phase 4. Keyword `Fast Booking` is flavor. |
| 3 | `bw-c-003` | `broadcast_camera` | **Broadcast 4K Camera Rig** | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `RARE` / `FACILITIES` (`Anti Workstudy`) | 5 | `2/6` (`max: 6`) | `Telephoto Zoom` -> `ABILITY_TELEPHOTO_ZOOM` (`END_OF_SHIFT`, `BUFF_STAT: 0` + `turn_manager.ts` `+1 Attack` in `slot_2`) | `/assets/cards/art/broadcast_4k_rig.jpg` (**ON DISK**) | **HOLD (Q7):** Printed text in `mock_controller.ts:69` says *"Generates +2 Influence"*, while `abilities.ts:500` & engine grant **+1 Attack** in centre slot (`slot_2`). Cosmetic `attachments: ['Heavy Duty Tripod']` in `CARD_LIBRARY` is not instantiated as engine `CardInstance` attachment. |
| 4 | `bw-c-004` | `marcus_audio` | **Marcus, Audio Wizard** | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `UNCOMMON` / `TECH` (`Student`) | 3 | `3/3` (`max: 3`) | `Pin Access Removed` -> `ABILITY_ROOT_CAUSE_ANALYSIS` (`ON_DEPLOY`, `SILENCE_CHARACTER`, `ANY_ENEMY_CHARACTER`) | `/assets/cards/art/marcus_audio.jpg` (**ON DISK**) | **Verified:** Full match between printed text and engine. |
| 5 | `bw-c-005` | `bulb_catastrophe` | **Projector Bulb Catastrophe** | `INCIDENT` / `undefined` | `UNCOMMON` / `CHAOS` (`1/1`) | 2 | `0/0` (Spell) | `Cap Stone Order` -> `ABILITY_HOT_LIGHTS` (`ON_PLAY`, `DAMAGE: 2`, `ALL_CHARACTERS`) | `/assets/cards/art/projector_bulb_catastrophe.jpg` (**ON DISK**) | **Verified:** Full match between printed text and engine. |
| 6 | `bw-c-006` | `gaffer_tape` | **Industrial Gaffer Tape** | `EQUIPMENT` / `undefined` | `COMMON` / `FACILITIES` (`Anti Workstudy`) | 1 | `+0/+0` + `Guard` | `Staging Order 1` -> `ABILITY_FRONT_DESK_GUARD` + `grantedKeywords: ['Ablative', 'Attachment', 'Staging Order 1']` | `/assets/cards/art/industrial_gaffer_tape.jpg` (**ON DISK**) | **Verified + HOLD (Q8 / E-25):** `normalizeKeywordName('Staging Order 1')` maps to `'Front Desk Guard'` (`state.ts:1053`). Keyword `'Ablative'` grants `0` buffer/health (frozen on HOLD). |
| 7 | `bw-c-007` | `emergency_override` | **Emergency Equipment Override** | `POLICY` / `undefined` | `RARE` / `ADMIN` (`Tech`) | 3 | `0/0` (Policy) | `Executive Exemption` -> `ABILITY_EXECUTIVE_EXEMPTION` (`ON_PLAY`, `DISRUPT_QUEUE: 0`, resolves front friendly ticket) | `/assets/cards/art/emergency_override.jpg` (**ON DISK**) | **Verified:** Enacts active Policy and immediately resolves front friendly queue ticket. |
| 8 | `bw-c-008` | `freelance_grip` | **Freelance Studio Grip** | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `COMMON` / `FACILITIES` (`Anti Workstudy`) | 2 | `2/4` (`max: 4`) | `Heavy Rigging` -> `ABILITY_HEAVY_RIGGING` (`ON_DAMAGE_TAKEN`, `BUFF_STAT: 0`) + passive `-1` combat damage in `combat.ts:339` | `/assets/cards/art/freelance_grip.jpg` (**MISSING ON DISK**) | **Verified (Engine) / Missing Art File:** Takes 1 less combat damage. Catalog entry `ABILITY_HEAVY_RIGGING` also fires a harmless `+0/+0` `ON_DAMAGE_TAKEN` trigger. Artwork `.jpg` missing on disk (uses procedural fallback). |
| 9 | `bw-c-009` | `maya_warden` | **Maya, Equipment Warden** | `CHARACTER` / `SUPERVISOR` (`isWorkStudy: false`) | `SUPERVISOR` / `ADMIN` (`Tech`) | 4 | `3/6` (`max: 6`) | `Asset Tag Interrogation` -> `ABILITY_ASSET_TAG_INTERROGATION` (`ON_DEPLOY`, `MODIFY_SHIFT: 1`) + passive `+1` Shift enemy deploy tax | `/assets/cards/art/maya_warden.jpg` (**ON DISK**) | **HOLD (Q4):** Passive `+1` Shift deploy tax on enemy characters works (`actions.ts:159`), AND `ABILITY_ASSET_TAG_INTERROGATION` grants Maya's controller `+1` temp Shift on `ON_DEPLOY` (frozen on HOLD). |
| 10 | `bw-c-010` | `audit_intern` | **First-Year Audit Intern** | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `COMMON` / `ADMIN` (`Tech`) | 1 | `2/2` (`max: 3`, starts injured `2/3`) | *(None — Vanilla Work Study)* | `/assets/cards/art/audit_intern.jpg` (**MISSING ON DISK**) | **Verified (Decision C2) / Missing Art File:** Preserves `health: 2, maxHealth: 3` (`stamina: 2, maxStamina: 3`) so Intern enters injured at `2/3` and can be healed to `3/3`. Artwork `.jpg` missing on disk. |
| 11 | `bw-c-011` | `prof_hendershot` | **Prof. Hendershot (Guest Lecturer)** | `CHARACTER` / `FACULTY` (`isWorkStudy: false`) | `RARE` / `CHAOS` (`1/1`) | 4 | `4/3` (`max: 5`, starts injured `3/5`) | `Rapid Return` -> `ABILITY_HEAVY_FLIGHT_CASE` (`ON_DAMAGE_TAKEN`, `DAMAGE: 1`, `ATTACKER`) | `/assets/cards/art/prof_hendershot.jpg` (**MISSING ON DISK**) | **Verified (Decision C3) + HOLD (Q8) / Missing Art File:** Preserves `health: 3, maxHealth: 5` and `Rapid Return` 1 retaliate damage. **HOLD (Q8):** Keyword `Tenured Immunity` is unimplemented/frozen. Artwork `.jpg` missing on disk. |
| 12 | `bw-c-012` | `senior_archivist` | **Senior Archivist Eleanor** | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `UNCOMMON` / `BOOKING` (`CHAOS`) | 3 | `3/5` (`max: 5`) | `Late Fines` -> `ABILITY_BUREAUCRATIC_RED_TAPE` (`START_OF_SHIFT`, `MODIFY_SHIFT: 0`, `SELF`) | `/assets/cards/art/senior_archivist.jpg` (**MISSING ON DISK**) | **HOLD (Q2) / Missing Art File:** `Front Desk Guard` works; `Late Fines` (`ABILITY_BUREAUCRATIC_RED_TAPE`, `primaryValue: 0`) is a no-op frozen on HOLD. Artwork `.jpg` missing on disk. |
| 13 | `bw-c-013` | `asset_tag_drone` | **Sub-Basement Asset Drone** | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `COMMON` / `TECH` (`Student`) | 1 | `1/2` (`max: 2`) | *(None — Vanilla Work Study)* | `/assets/cards/art/asset_drone.jpg` (**MISSING ON DISK**) | **Verified / Missing Art File:** Vanilla `1/2` Work Study. Artwork `.jpg` missing on disk. |
| 14 | `bw-c-014` | `coffee_spill` | **Dark Roast on the Soundcraft** | `INCIDENT` / `undefined` | `COMMON` / `CHAOS` (`1/1`) | 1 | `0/0` (Spell) | `Fader Corroder` -> `ABILITY_FADER_CORRODER` (`ON_PLAY`, `SILENCE_CHARACTER`, `secondaryValue: 1` exhaust, `ANY_ENEMY_CHARACTER`) | `/assets/cards/art/dark_roast_soundcraft.jpg` (**ON DISK**) | **HOLD (Q6 / E-27):** Printed text says *"Silence target character"*, while engine restricts `targetFilter` to `'ANY_ENEMY_CHARACTER'` (frozen on HOLD). |
| 15 | `bw-c-015` | `c_stand_forest` | **Forest of Century Stands** | `POLICY` / `undefined` | `UNCOMMON` / `FACILITIES` (`Anti Workstudy`) | 2 | `0/0` (Policy) | `Trip Hazard Zone` ->*(Not in `CANONICAL_ABILITY_CATALOG`; hardcoded by `cardDefId === 'c_stand_forest'` in `actions.ts`)* | `/assets/cards/art/century_stands.jpg` (**ON DISK**) | **HOLD (Q3) + Missing Catalog Entry:** `abilityName: 'Trip Hazard Zone'` has no entry in `CANONICAL_ABILITY_CATALOG` (`abilities: []`), relying on hardcoded `c_stand_forest` checks in `actions.ts:775,809`. Suppresses deploy-turn attacks (`Rush`/`First Responder`); extra-turn exhaust is frozen on HOLD. |
| 16 | `bw-c-016` | `admin_walkie_talkie` | **Admin Walkie-Talkie (Channel 3)** | `EQUIPMENT` / `undefined` | `COMMON` / `ADMIN` (`Tech`) | 2 | `+1/+2` | *(None — Stat Equipment)* | `/assets/cards/art/walkie_talkie.jpg` (**ON DISK**) | **HOLD (Q5 / E-23):** Printed text says *"Grants +1 Attack and +2 Health to host Work Study"*, while engine allows attaching to any friendly character including Supervisors/Faculty (frozen on HOLD). |
| 17 | `bw-c-017` | `double_booked_studio` | **Double-Booked Studio 4B** | `INCIDENT` / `undefined` | `UNCOMMON` / `BOOKING` (`CHAOS`) | 3 | `0/0` (Spell) | `Snow Day` -> `ABILITY_MANDATORY_REVIEW` (`ON_PLAY`, `RETURN_TO_HAND`, `ANY_ENEMY_CHARACTER`) | `/assets/cards/art/double_booked_4b.jpg` (**MISSING ON DISK**) | **HOLD (Q6 / E-27) / Missing Art File:** Printed text says *"Return an opposing Work Study"*, while engine `ABILITY_MANDATORY_REVIEW` targets `'ANY_ENEMY_CHARACTER'` (frozen on HOLD). Artwork `.jpg` missing on disk. |
| 18 | `bw-c-018` | `overdue_red_notice` | **Overdue Equipment Red Notice** | `INCIDENT` / `undefined` | `COMMON` / `BOOKING` (`CHAOS`) | 2 | `0/0` (Spell) | `Pending Approval` -> `ABILITY_RESERVATION_HOLD` (`ON_PLAY`, `DISRUPT_QUEUE: 1`, `PENDING_QUEUE_TICKET`) | `/assets/cards/art/overdue_red_notice.jpg` (**ON DISK**) | **Verified:** Full match between printed text, engine, and artwork on disk. |
| 19 | `bw-c-019` | `assistant_booking_coord` | **Assistant Booking Coordinator** | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `UNCOMMON` / `BOOKING` (`CHAOS`) | 3 | `2/5` (`max: 5`) | `Happy Vicky` -> `ABILITY_SUPERVISOR_COUNSEL` (`ON_DEPLOY`, `HEAL_MORALE`, overridden `primaryValue: 2`) | `/assets/cards/art/assistant_booking_coord.jpg` (**MISSING ON DISK**) | **Verified (Engine) / Missing Art File:** `cardBridge.ts:326` overrides catalog `primaryValue: 4` with `builtIn.abilityPrimaryValue: 2` (matching printed *"Restore 2 Player Health"*). Note: `customDescription` on cloned ability still says `"Restore 4 Player Health"`. Artwork `.jpg` missing on disk. |
| 20 | `bw-c-020` | `shotgun_boom_rig` | **High-Gain Shotgun Boom Rig** | `EQUIPMENT` / `undefined` | `RARE` / `TECH` (`Student`) | 3 | `+3/+1` + `First Responder` | *(None — Keyword + Stat Equipment)* | `/assets/cards/art/shotgun_boom_rig.jpg` (**MISSING ON DISK**) | **Verified (Engine) / Missing Art File:** Grants `+3/+1` and `First Responder`. Artwork `.jpg` missing on disk. |
| 21 | `bw-c-021` | `lost_key_fob` | **Lost Master Key Fob** | `EQUIPMENT` / `undefined` | `COMMON` / `FACILITIES` (`Anti Workstudy`) | 1 | `+0/+2` + `Infiltration` | *(None — Keyword + Stat Equipment)* | `/assets/cards/art/lost_key_fob.jpg` (**MISSING ON DISK**) | **Verified (Engine) / Missing Art File:** Grants `+0/+2` and `Infiltration`. Artwork `.jpg` missing on disk. |
| 22 | `bw-c-022` | `red_bull_stash` | **Emergency Coffee Stash (Red Bull Reserve)** | `INCIDENT` / `undefined` | `COMMON` / `TECH` (`Student`) | 1 | `0/0` (Spell) | `Gaffer Tape Patch` -> `ABILITY_GAFFER_TAPE_PATCH` (`ON_DEPLOY` normalized to Incident step, `HEAL_STAMINA: 3`, `ANY_FRIENDLY_CHARACTER`) | `/assets/cards/art/emergency_coffee_stash.jpg` (**MISSING ON DISK**) | **HOLD (Q6 / E-27) + Shared Ability Name / Missing Art File:** Shares `abilityName: 'Gaffer Tape Patch'` with `bw-c-001`. Printed text says *"target friendly Work Study"*, while engine targets `'ANY_FRIENDLY_CHARACTER'` (frozen on HOLD). Artwork `.jpg` missing on disk. |

---

#### Part B: 19 Imported Physical Archive Cards (Live IndexedDB `BookingWarsArchiveDB`)

All 19 imported cards have `id === templateId === playableCardId` (`play-...`), `category === 'VALID_PLAYABLE'`, and valid paired physical scan binaries in `archive_records` / `archive_binaries` resolved via `CardArtworkManager.acquireArtworkUrl(archiveId, 'FRONT')`.

| # | `playableCardId` (`id` / `templateId`) | Title (`displayName`) | Source Physical Scan | `cardType` / Engine `subtype` | UI Rarity -> Engine Rarity / Internal Dept (`UI Label`) | Shift Cost | Stats (`Atk/HP`) | Stored Ability Name & Engine `abilityId` | Integrity & Engine vs. Printed Status |
| :---: | :--- | :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| 23 | `play-1794932777141-46f01` | **TOBY FRONT** | `TOBY_FRONT.png` | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `COMMON` -> `STUDENT_WORKER` / `TECH` (`Student`) | 3 | `3/4` | *(None — Vanilla Work Study)* | **Verified:** Legacy record without explicit `isWorkStudy` in IndexedDB is classified as `isWorkStudy: true, subtype: 'WORK_STUDY'` by Phase 6 fix (`cardCompatibilityValidator.ts:351-355`). |
| 24 | `play-1794936160651-l42m8` | **ROB AMBROSE AUDU FRONT** | `ROB AMBROSE-AUDU FRONT.jpg` | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `COMMON` -> `STUDENT_WORKER` / `TECH` (`Student`) | 2 | `1/2` | *(None — Vanilla Work Study)* | **Verified:** Clean vanilla Work Study character. |
| 25 | `play-1794936230690-ifpu0` | **STERN CARRARA FRONT** | `STERN CARRARA FRONT.jpg` | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `UNCOMMON` -> `SHIFT_LEAD` / `FACILITIES` (`Anti Workstudy`) | 4 | `4/3` | `NO shift coverage` -> `ABILITY_UNATTENDED_RODENT` (`ON_CLOCK_OUT`, `DAMAGE: 2`, `RANDOM_ENEMY_CHARACTER`) | **Verified:** Deals 2 damage to random enemy character on Clock Out. |
| 26 | `play-1794936285427-ydpie` | **DOODLE FRONT** | `DOODLE FRONT.jpg` | `INCIDENT` / `undefined` | `UNCOMMON` -> `SHIFT_LEAD` / `BOOKING` (`CHAOS`) | 3 | `0/0` (Spell) | `Red bull` -> `ABILITY_COFFEE_BREAK` (`START_OF_SHIFT`, `HEAL_STAMINA: 2`, `SELF` -> normalized to `ANY_FRIENDLY_CHARACTER`, `requiresManualTarget: true`) | **Verified (Decision B Option 1A + Phase 6) + HOLD (Q1 Detail):** Stored in IndexedDB as `INCIDENT` with passive character ability `ABILITY_COFFEE_BREAK` (`START_OF_SHIFT`, `SELF`). `turn_manager.ts:208-217` normalizes `SELF -> ANY_FRIENDLY_CHARACTER` with manual target selection so it heals a friendly character for 2 instead of fizzling. Further `Q1` redesign remains frozen on HOLD. |
| 27 | `play-1794936323138-bhvy5` | **DRE FRONT** | `DRE FRONT.jpg` | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `RARE` -> `SUPERVISOR` (in `validateImportedCard`) / `BOOKING` (`CHAOS`) | 6 | `4/5` | `Cap Stone Order` -> `ABILITY_HOT_LIGHTS` (`ON_PLAY`, `DAMAGE: 2`, `ALL_CHARACTERS`) | **Verified + Self-Damage Note:** Shares `ABILITY_HOT_LIGHTS` (`ON_PLAY`, `ALL_CHARACTERS`) with `bw-c-005`. Because `DRE FRONT` is a `CHARACTER` already placed on the battlefield before `ON_PLAY` fires, `ALL_CHARACTERS` includes `DRE FRONT` itself (damaging `DRE FRONT` from `4/5` to `4/3` on hand deploy). Also note `normalizeRarity('RARE')` in `cardCompatibilityValidator.ts:442` maps `'RARE'` to `'SUPERVISOR'` for `validateImportedCard` payload (see Section 5.4). |
| 28 | `play-1794936333201-6c73d` | **DIANA** | `DIANA .png` | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `COMMON` -> `STUDENT_WORKER` / `TECH` (`Student`) | 1 | `1/2` | *(None — Vanilla Work Study)* | **Verified (Phase 6):** Classified as `isWorkStudy: true, subtype: 'WORK_STUDY'`; verified live as legal target for `ANIME LIGHT METER` (`Helping Hand` `+2/+2`). |
| 29 | `play-1794936364100-rqhv3` | **GRIFF FRONT** | `GRIFF_FRONT.png` | `EQUIPMENT` / `undefined` | `UNCOMMON` -> `SHIFT_LEAD` / `ADMIN` (`Tech`) | 4 | `+1/+5` + `Guard` + `First-Damage Shield` | `Successful scan` -> `ABILITY_DIVINE_LANYARD` (`ON_DEPLOY`, `BUFF_STAT: 0`, grants `hasFirstDamageShield = true`) | **Verified:** Grants `+1/+5` (`equipmentBonus`), `Front Desk Guard`, and first-damage shield (`grantFirstDamageShield` in `actions.ts:763` & `turn_manager.ts:858`). |
| 30 | `play-1794947942127-163c3` | **DYLAN WRAY FRONT** | `DYLAN WRAY FRONT.jpg` | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `COMMON` -> `STUDENT_WORKER` / `TECH` (`Student`) | 2 | `2/2` | *(None — Vanilla Work Study)* | **Verified:** Clean vanilla Work Study character. |
| 31 | `play-1794947957202-xu7nh` | **ELIZA FRONT** | `ELIZA FRONT.jpg` | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `COMMON` -> `STUDENT_WORKER` / `TECH` (`Student`) | 3 | `3/4` | *(None — Vanilla Work Study)* | **Verified:** Clean vanilla Work Study character. |
| 32 | `play-1794947964629-vllp9` | **JAMES FRONT** | `JAMES FRONT.jpg` | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `COMMON` -> `STUDENT_WORKER` / `TECH` (`Student`) | 3 | `3/4` | *(None — Vanilla Work Study)* | **Verified:** Clean vanilla Work Study character. |
| 33 | `play-1794948004988-xfteo` | **NOLAN RYAN** | `NOLAN RYAN.png` | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `UNCOMMON` -> `SHIFT_LEAD` / `FACILITIES` (`Anti Workstudy`) | 5 | `4/3` | `Express Checkout` -> `ABILITY_EXPRESS_CHECKOUT` (`ON_DEPLOY`, `DRAW_CARDS: 1`, `SELF`) | **Verified:** Draws 1 card on deploy. |
| 34 | `play-1794948136285-6zqov` | **ALI FRONT** | `ALI FRONT.jpg` | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `COMMON` -> `STUDENT_WORKER` / `TECH` (`Student`) | 1 | `3/4` | *(None — Vanilla Work Study)* | **Verified:** Clean vanilla Work Study character. |
| 35 | `play-1794948152723-5r8xm` | **CARRARA FRONT** | `CARRARA FRONT.jpg` | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `COMMON` -> `STUDENT_WORKER` / `TECH` (`Student`) | 2 | `3/4` | *(None — Vanilla Work Study)* | **Verified:** Clean vanilla Work Study character. (Distinct card from `STERN CARRARA FRONT` `play-1794936230690-ifpu0`.) |
| 36 | `play-1794948166020-ghdwq` | **JENNA DODMAN FRONT** | `JENNA DODMAN FRONT.jpg` | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `COMMON` -> `STUDENT_WORKER` / `TECH` (`Student`) | 4 | `2/3` | *(None — Vanilla Work Study)* | **Verified:** Clean vanilla Work Study character. |
| 37 | `play-1794948176870-qp99q` | **LASERS FRONT** | `LASERS FRONT.png` | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `COMMON` -> `STUDENT_WORKER` / `TECH` (`Student`) | 6 | `5/5` | *(None — Vanilla Work Study)* | **Verified:** Clean vanilla Work Study character. |
| 38 | `play-1794948211131-49jl7` | **UNDEAD SPENCER FRONT** | `UNDEAD SPENCER FRONT.png` | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `RARE` -> `SUPERVISOR` (in `validateImportedCard`) / `BOOKING` (`CHAOS`) | 10 | `9/9` | *(None — Vanilla Work Study)* | **Verified (Engine & Hand) / Queued for Gate 6 Live Play:** Valid `10`-cost `9/9` Work Study character (`10 <= 10` cost max, `9 <= 12` attack max, `9 <= 15` health max). Drawn in hand in `bw-match-9985` & `bw-match-7174`; queued for Stage 8 Gate 6 live battlefield deployment. |
| 39 | `play-1795099793550-v6cen` | **ANIME LIGHT METER** | `ANIME LIGHT METER.jpg` | `INCIDENT` / `undefined` | `UNCOMMON` -> `SHIFT_LEAD` / `TECH` (`Student`) | 4 | `0/0` (Spell) | `Helping Hand` -> `ABILITY_HELPING_HAND` (`ON_PLAY`, `BUFF_STAT: +2/+2`, `FRIENDLY_WORK_STUDY`, `PERMANENT`, `requiresManualTarget: true`) | **Verified (Pass B):** 19th imported card; grants `+2/+2` permanently to target friendly Work Study character. Verified live in `bw-match-7174` on `DIANA` (`1/2 -> 3/4`) and `First-Year Audit Intern` (`2/2 -> 4/4`). |
| 40 | `play-1795099823926-ldmhe` | **BOOKING CENTER BABY FRONT** | `BOOKING CENTER BABY FRONT.jpg` | `INCIDENT` / `undefined` | `UNCOMMON` -> `SHIFT_LEAD` / `BOOKING` (`CHAOS`) | 1 | `0/0` (Spell) | `Pin Access Removed` -> `ABILITY_ROOT_CAUSE_ANALYSIS` (`ON_DEPLOY` normalized to Incident step, `SILENCE_CHARACTER`, `ANY_ENEMY_CHARACTER`) | **Verified (Pass B):** Shares `ABILITY_ROOT_CAUSE_ANALYSIS` with `Marcus, Audio Wizard` (`bw-c-004`). `normalizeIncidentSteps` executes its `ON_DEPLOY`-tagged silence effect cleanly when cast as an Incident. |
| 41 | `play-1795099940950-6mu8i` | **AUDIO DISTRUPTION TOBIAS** | `DISTRUPTION FRONT.jpg` | `CHARACTER` / `WORK_STUDY` (`isWorkStudy: true`) | `COMMON` -> `STUDENT_WORKER` / `TECH` (`Student`) | 6 | `2/3` | `NO shift coverage` -> `ABILITY_UNATTENDED_RODENT` (`ON_CLOCK_OUT`, `DAMAGE: 2`, `RANDOM_ENEMY_CHARACTER`) | **Verified (Pass A/B):** Shares `ABILITY_UNATTENDED_RODENT` with `STERN CARRARA FRONT`. Source scan spelling `"DISTRUPTION"` is preserved in IndexedDB `displayName`. |

---

### 4.4 Integrity Cross-Check Findings

#### A. Identifier & Title Uniqueness (`BUILT_IN_CARD_IDS` & `playableCardId`)
- **Zero Duplicate IDs:** All 22 official `id` values (`bw-c-001`..`bw-c-022`), all 22 official `templateId` values (`dave_maestro`..`red_bull_stash`), and all 19 imported `playableCardId` values (`play-...`) are 100% unique (63 distinct identifier strings across 41 cards).
- **`BUILT_IN_CARD_IDS` Completeness ([cardCompatibilityValidator.ts:50-95](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardCompatibilityValidator.ts#L50-L95)):** Contains all 22 `templateId` strings and all 22 `bw-c-001..022` `id` strings (`44` entries total), plus `RESERVED_SYSTEM_IDS` (`p1`, `p2`, `CONFIG_A..E`, `MASTER_KEY`), preventing any imported card from colliding with built-in cards.
- **Zero Duplicate Card Titles:** All 41 card titles (`name` / `displayName`) are unique. Two imported cards depict Carrara (`CARRARA FRONT` `play-1794948152723-5r8xm`, 2-cost `3/4` vanilla; and `STERN CARRARA FRONT` `play-1794936230690-ifpu0`, 4-cost `4/3` with `NO shift coverage`), with distinct IDs, distinct titles, and distinct scans.
- **Shared Ability Names Across Different Cards (Intentional Reuse):**
  - `Gaffer Tape Patch` (`ABILITY_GAFFER_TAPE_PATCH`): used by `bw-c-001` (`Dave, Patch Bay Maestro`, Character `ON_DEPLOY`) and `bw-c-022` (`Emergency Coffee Stash`, Incident).
  - `Cap Stone Order` (`ABILITY_HOT_LIGHTS`): used by `bw-c-005` (`Projector Bulb Catastrophe`, Incident) and `play-1794936323138-bhvy5` (`DRE FRONT`, Character).
  - `Pin Access Removed` (`ABILITY_ROOT_CAUSE_ANALYSIS`): used by `bw-c-004` (`Marcus, Audio Wizard`, Character) and `play-1795099823926-ldmhe` (`BOOKING CENTER BABY FRONT`, Incident).
  - `NO shift coverage` (`ABILITY_UNATTENDED_RODENT`): used by `play-1794936230690-ifpu0` (`STERN CARRARA FRONT`) and `play-1795099940950-6mu8i` (`AUDIO DISTRUPTION TOBIAS`).
- **Duplicate Ability `name` Inside `CANONICAL_ABILITY_CATALOG` ([abilities.ts:224-453](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/abilities.ts#L224-L453)):**
  - `ABILITY_GAFFER_TAPE_PATCH` (`HEAL_STAMINA: 3`, line 226) and `ABILITY_DIRECT_REPAIR` (`HEAL_STAMINA: 2`, line 425) both have `name: 'Gaffer Tape Patch'`. Because `cardBridge.ts:318` uses `Object.values(CANONICAL_ABILITY_CATALOG).find(a => a.name.trim().toLowerCase() === normName)`, name-based lookup always matches `ABILITY_GAFFER_TAPE_PATCH` first (`primaryValue: 3`), making `ABILITY_DIRECT_REPAIR` unreachable by name lookup.
  - `ABILITY_BUDGET_REALLOCATION` (`MODIFY_SHIFT: 2`, line 269) and `ABILITY_EMERGENCY_FUNDING` (`MODIFY_SHIFT: 1`, line 447) both have `name: 'Shift Help'`. Name-based lookup always matches `ABILITY_BUDGET_REALLOCATION` first.

#### B. Artwork Registry vs. Physical Disk Audit ([cardArtworkRegistry.ts:25-89](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L25-L89) vs. `public/assets/cards/art/`)
- **Registry Key Coverage:** `OFFICIAL_CARD_ARTWORK` now includes keys for all 22 `bw-c-001..022` IDs and all 22 `templateId`s (plus 11 legacy filename aliases = 55 keys mapping to 22 target `.jpg` paths). Earlier key-to-`templateId` mismatches (`broadcast_camera`, `admin_walkie_talkie`, `coffee_spill`, `c_stand_forest`, `asset_tag_drone`, `double_booked_studio`, `red_bull_stash`) have all been aliased in `cardArtworkRegistry.ts`.
- **Disk Existence Check (`ls -la public/assets/cards/art/`):**
  - **12 `.jpg` files exist on disk** (`756 KB` to `1,015 KB` each):
    1. `dave_maestro.jpg` (`bw-c-001`)
    2. `sarah_cable.jpg` (`bw-c-002`)
    3. `broadcast_4k_rig.jpg` (`bw-c-003`)
    4. `marcus_audio.jpg` (`bw-c-004`)
    5. `projector_bulb_catastrophe.jpg` (`bw-c-005`)
    6. `industrial_gaffer_tape.jpg` (`bw-c-006`)
    7. `emergency_override.jpg` (`bw-c-007`)
    8. `maya_warden.jpg` (`bw-c-009`)
    9. `dark_roast_soundcraft.jpg` (`bw-c-014`)
    10. `century_stands.jpg` (`bw-c-015`)
    11. `walkie_talkie.jpg` (`bw-c-016`)
    12. `overdue_red_notice.jpg` (`bw-c-018`)
  - **10 registered `.jpg` paths in `OFFICIAL_CARD_ARTWORK` do NOT exist on disk** (404 on `<img src>` -> triggers `onError={() => setImageError(true)}` in [CardView.tsx:277](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardView.tsx#L277) -> degrades gracefully to `<CardArtFallback />` procedural vector art):
    1. `/assets/cards/art/freelance_grip.jpg` (`bw-c-008`)
    2. `/assets/cards/art/audit_intern.jpg` (`bw-c-010`)
    3. `/assets/cards/art/prof_hendershot.jpg` (`bw-c-011`)
    4. `/assets/cards/art/senior_archivist.jpg` (`bw-c-012`)
    5. `/assets/cards/art/asset_drone.jpg` (`bw-c-013`)
    6. `/assets/cards/art/double_booked_4b.jpg` (`bw-c-017`)
    7. `/assets/cards/art/assistant_booking_coord.jpg` (`bw-c-019`)
    8. `/assets/cards/art/shotgun_boom_rig.jpg` (`bw-c-020`)
    9. `/assets/cards/art/lost_key_fob.jpg` (`bw-c-021`)
    10. `/assets/cards/art/emergency_coffee_stash.jpg` (`bw-c-022`)

#### C. Starter Deck & Stale Reference Check
- **Starter Deck (`createDefaultStarterDeck` in [savedDeckService.ts:107-134](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/savedDeckService.ts#L107-L134)):** Note that `STAGE8_BASELINE.md` Section 3.B cited an older 18-card starter deck defect, whereas live inspection of `src/ui/archive/savedDeckService.ts:107-134` confirms `createDefaultStarterDeck()` currently contains **17 entries summing to 30 cards** (`1` Supervisor `dave_maestro` + `29` non-Supervisors across 16 official `templateId`s, max 2 copies each).
- **Stale Comment in `cardBridge.ts:7`:** Header comment still says *"Unifies 15 built-in cards (CARD_LIBRARY)"*, whereas `CARD_LIBRARY` has 22 built-in cards.
- **Unreferenced Policy ID in `mock_controller.ts:765`:** `MockGameController.playCard` checks `oppPolicy.templateId === 'c_strict_audit'`, which is not one of the 22 cards in `CARD_LIBRARY` (an engine-test policy ID).
- **Cosmetic Demo Queue Card Names in `mock_controller.ts:553,561,569`:** `createInitialDemoState()` clones `CARD_LIBRARY[2]`, `CARD_LIBRARY[14]`, and `CARD_LIBRARY[7]` into the demo queue with overridden display names (`'RED V-Raptor 8K Package'`, `'Mobile Audio Console'`, `'Steadicam Support Arm'`). These only exist in the static mock demo state, not in live engine matches.

---

## 5. Confirmed Issues

1. **10 Official Card Artwork `.jpg` Files Registered in `cardArtworkRegistry.ts` Are Missing from `public/assets/cards/art/`:**
   - **Evidence:** `OFFICIAL_CARD_ARTWORK` ([cardArtworkRegistry.ts:40-80](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L40-L80)) maps `bw-c-008`, `bw-c-010`, `bw-c-011`, `bw-c-012`, `bw-c-013`, `bw-c-017`, `bw-c-019`, `bw-c-020`, `bw-c-021`, and `bw-c-022` to `/assets/cards/art/*.jpg` files that do not exist on disk (`ls -la public/assets/cards/art/` shows 12 `.jpg` files).
   - **Runtime Impact:** Every render of those 10 official cards in `CardView.tsx` attempts to fetch a non-existent `.jpg` URL, fails with a 404 image error, and falls back via `onError={() => setImageError(true)}` to `<CardArtFallback />` (and in 3D `cardTextureGenerator.ts`, `loadImage` fails and draws the two-letter monogram circle).
2. **`Forest of Century Stands` (`bw-c-015`) Ability `'Trip Hazard Zone'` Is Missing from `CANONICAL_ABILITY_CATALOG`:**
   - **Evidence:** `mock_controller.ts:296` defines `abilityName: 'Trip Hazard Zone'`, but `CANONICAL_ABILITY_CATALOG` in `src/engine/abilities.ts` has no entry named `'Trip Hazard Zone'`. Consequently, `cardBridge.convertBuiltInToEngineCardDefinition()` (`cardBridge.ts:317-320`) produces `abilities: []`, and the card's effect relies exclusively on hardcoded `cardDefId === 'c_stand_forest'` checks in `actions.ts:775,809`.
3. **Duplicate Ability Names in `CANONICAL_ABILITY_CATALOG` Shadow Secondary Catalog Entries:**
   - **Evidence:** In `src/engine/abilities.ts`, `ABILITY_GAFFER_TAPE_PATCH` (line 226) and `ABILITY_DIRECT_REPAIR` (line 425) both use `name: 'Gaffer Tape Patch'`; similarly, `ABILITY_BUDGET_REALLOCATION` (line 269) and `ABILITY_EMERGENCY_FUNDING` (line 447) both use `name: 'Shift Help'`. Because `cardBridge.ts:318` resolves built-in abilities by `.find(a => a.name.trim().toLowerCase() === normName)`, `ABILITY_DIRECT_REPAIR` and `ABILITY_EMERGENCY_FUNDING` are permanently shadowed during name-based lookup.
4. **`cardCompatibilityValidator.ts` Drops `maxHealth` / `maxStamina` When Constructing `engineCardDefinition` for Imported Character Cards:**
   - **Evidence:** In [cardCompatibilityValidator.ts:358-377](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardCompatibilityValidator.ts#L358-L377), `validate()` computes `cardMaxHealth` at line 266, passes it only to `equipmentBonus` (lines 288, 290), and omits `maxHealth` and `maxStamina` from `engineCardDefinition` for `CHARACTER` cards (unlike `cardBridge.convertBuiltInToEngineCardDefinition` at `cardBridge.ts:367,370` which includes both). While none of the current 15 imported Character cards start injured (`health === maxHealth`), any future imported Character card with `health < maxHealth` would lose its `maxHealth` in the engine.
5. **`CardView.tsx` Unconditionally Labels All `CHARACTER` Cards as `'Work Study'` in the Card Header Bar:**
   - **Evidence:** [CardView.tsx:102-104](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardView.tsx#L102-L104) (`getCardTypeDisplayName`) returns `'Work Study'` for every `card.cardType === 'CHARACTER'` regardless of `card.rarity === 'SUPERVISOR'` (`Dave`, `Maya`) or Faculty (`Prof. Hendershot`), even though engine rules strictly exclude Supervisors and Faculty from `isWorkStudyCard()` (`abilities.ts:1109-1130`).
6. **`Assistant Booking Coordinator` (`bw-c-019`) Cloned Engine Ability Retains Un-Updated `customDescription` (`"Restore 4 Player Health"` vs. `primaryValue: 2`):**
   - **Evidence:** [cardBridge.ts:326-328](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardBridge.ts#L326-L328) overrides `finalAbility.primaryValue = builtIn.abilityPrimaryValue` (`2`), overriding `ABILITY_SUPERVISOR_COUNSEL`'s default `4`, but leaves `finalAbility.customDescription` as `'Restore 4 Player Health to your Supervisor.'` while `mock_controller.ts:374` displays `'Restore 2 Player Health to your Supervisor.'`.
7. **Printed Text vs. Engine Implementation Discrepancies Explicitly Frozen on `HOLD` (Documented Cleanly — Do Not Decide or Modify Without Director Ruling):**
   - **`bw-c-001` (`Dave, Patch Bay Maestro`) — HOLD (Q8):** Keyword `'Rapid Solder'` has no engine implementation. *(Initial `staminaBuffer: 2` was approved and repaired under Decision C1.)*
   - **`bw-c-002` (`Sarah, Cable Wrangler`) — HOLD (E-28):** `Fast Track` (`ABILITY_FAST_TRACK`) reduces friendly queue ticket countdowns by 1 turn, but does not set `pendingQueueResolutionScope: 'ACTIVE_ONLY'`, so tickets reduced to `0` during Phase 4 wait until next turn's `SHIFT_START` to deploy.
   - **`bw-c-003` (`Broadcast 4K Camera Rig`) — HOLD (Q7):** Printed `abilityDesc` in `mock_controller.ts:69` still reads *"End of Shift: Generates +2 Influence if occupying the centre slot"* (and keyword `'High Influence'`), whereas the engine (`abilities.ts:500`, `turn_manager.ts:1277-1285`) grants **+1 Attack** at End of Shift when occupying centre slot (`slot_2`).
   - **`bw-c-006` (`Industrial Gaffer Tape`) — HOLD (Q8 / E-25):** Keyword `'Ablative'` grants `0` `staminaBuffer` and `0` Health (card only grants `Front Desk Guard` via `'Staging Order 1'`).
   - **`bw-c-009` (`Maya, Equipment Warden`) — HOLD (Q4):** In addition to the printed passive `+1 Shift` deploy tax on opposing characters, `ABILITY_ASSET_TAG_INTERROGATION` fires `ON_DEPLOY` with `MODIFY_SHIFT: 1`, granting Maya's controller `+1` temporary Shift on deploy.
   - **`bw-c-011` (`Prof. Hendershot`) — HOLD (Q8):** Keyword `'Tenured Immunity'` has no engine implementation. *(Starting injured health `3/5` was approved and repaired under Decision C3.)*
   - **`bw-c-012` (`Senior Archivist Eleanor`) — HOLD (Q2):** `Late Fines` (`ABILITY_BUREAUCRATIC_RED_TAPE`) has `primaryValue: 0` (`START_OF_SHIFT`, `MODIFY_SHIFT: 0`) and is a complete no-op in the engine.
   - **`bw-c-014` (`Dark Roast on the Soundcraft`) — HOLD (Q6 / E-27):** Printed text says *"Silence target character and exhaust them"*, whereas engine `ABILITY_FADER_CORRODER` restricts `targetFilter` to `'ANY_ENEMY_CHARACTER'`.
   - **`bw-c-015` (`Forest of Century Stands`) — HOLD (Q3):** Printed text in `STAGE_7_CARD_MECHANICS_AUDIT.md` / `mock_controller.ts:297` (*"Opposing characters entering battlefield arrive exhausted"*) currently only blocks `Rush`/`First Responder` attacks on the deploy turn; it does not keep opposing characters exhausted for an extra turn.
   - **`bw-c-016` (`Admin Walkie-Talkie`) — HOLD (Q5 / E-23):** Printed text says *"Grants +1 Attack and +2 Health to host Work Study"*, whereas engine allows attaching Equipment to any friendly character (including Supervisors and Faculty).
   - **`bw-c-017` (`Double-Booked Studio 4B`) — HOLD (Q6 / E-27):** Printed text says *"Return an opposing Work Study to its owner's hand"*, whereas engine `ABILITY_MANDATORY_REVIEW` targets `'ANY_ENEMY_CHARACTER'` (can bounce Supervisors and Faculty).
   - **`bw-c-022` (`Emergency Coffee Stash`) — HOLD (Q6 / E-27):** Printed text says *"Restore 3 Health to target friendly Work Study"*, whereas engine `ABILITY_GAFFER_TAPE_PATCH` targets `'ANY_FRIENDLY_CHARACTER'` (can heal Supervisors and Faculty).
   - **`play-1794936285427-ydpie` (`DOODLE FRONT`) — HOLD (Q1 Detail):** Stored in IndexedDB as an `INCIDENT` mapped to passive character ability `ABILITY_COFFEE_BREAK` (`Red bull`: *"Recover Health at the beginning of a Shift if undamaged"*, `START_OF_SHIFT`, `SELF`, `HEAL_STAMINA: 2`). Under **Decision B (Option 1A)**, `normalizeIncidentSteps` (`turn_manager.ts:208-217`) normalizes `SELF -> ANY_FRIENDLY_CHARACTER` with manual target selection so casting `DOODLE FRONT` heals a target friendly character for 2 Health; deeper redesign of `Q1` remains frozen on HOLD.

---

## 6. Suspected Issues

1. **Rarity Normalization Asymmetric Mapping in `cardCompatibilityValidator.ts:439-448` (`'RARE'` -> `'SUPERVISOR'`):**
   - **Evidence:** `CardCompatibilityValidator.normalizeRarity()` maps both `'SUPERVISOR'` and `'RARE'` to `'SUPERVISOR'` when constructing `enginePayload` for `validateImportedCard()`. In `card_importer.ts:362`, `isSupervisorFlag` checks `rarity === 'SUPERVISOR'`.
   - **Why It Is Suspected / fragile:** In `cardCompatibilityValidator.ts:276`, `enginePayload.isWorkStudy` is passed raw from `(card as any).isWorkStudy` (which is `undefined` on legacy imported `RARE` cards like `DRE FRONT` and `UNDEAD SPENCER FRONT`). If a user or import tool explicitly sets `isWorkStudy: true` or `subtype: 'WORK_STUDY'` on an imported `'RARE'` character card, `normalizeRarity('RARE') -> 'SUPERVISOR'` will cause `validateImportedCard()` (`card_importer.ts:372-375`) to reject the card with `"Supervisor card cannot be classified as Work Study"`, even though the card's actual UI rarity is `'RARE'` (which corresponds to `'DEPARTMENT_CHAIR'` or `'SUPERVISOR'` in `CardRarity` comments at `card_importer.ts:28-33`, where `SUPERVISOR` was comment-labeled `// Rare`).
2. **`DRE FRONT` (`play-1794936323138-bhvy5`) Self-Damage on Hand Deployment via `ABILITY_HOT_LIGHTS` (`ON_PLAY`):**
   - **Evidence:** `DRE FRONT` is a `4/5` `CHARACTER` mapped to `ABILITY_HOT_LIGHTS` (`Cap Stone Order`: *"Deal 2 damage to all characters on the battlefield"*, `trigger: 'ON_PLAY'`, `targetFilter: 'ALL_CHARACTERS'`). When deployed from hand, `DRE FRONT` is placed onto a battlefield slot first and then `ON_PLAY` triggers, dealing 2 AoE damage to all battlefield characters including `DRE FRONT` itself (entering at `4/3` injured). Furthermore, because `ABILITY_HOT_LIGHTS` has `trigger: 'ON_PLAY'` rather than `'ON_DEPLOY'`, if `DRE FRONT` is deployed via the Booking Queue (`RESERVE`), its AoE ability does not trigger upon queue resolution.
3. **`Broadcast 4K Camera Rig` (`bw-c-003`) Cosmetic `attachments: ['Heavy Duty Tripod']` Array in `CARD_LIBRARY`:**
   - **Evidence:** `mock_controller.ts:73` defines `attachments: ['Heavy Duty Tripod']` (a string array) on `CARD_LIBRARY[2]`. In the UI (`GameViewCard`), `attachments` is `string[]`, whereas in the engine (`CardInstance`), `attachments` is `CardInstance[]`. `convertBuiltInToEngineCardDefinition` ignores `builtIn.attachments`, so in live engine matches `Broadcast 4K Camera Rig` deploys with `0` attachments (`attachments: []`), whereas in `MockGameController` demo state it displays `'Heavy Duty Tripod'` as an attachment string.

---

## 7. Unknowns

1. **Historical Origin of the 10 Missing Official `.jpg` Artwork Files:**
   - As verified in `STAGE8_BASELINE.md` Section 3.C and our filesystem check, the 10 missing official `.jpg` files (`freelance_grip.jpg`, `audit_intern.jpg`, `prof_hendershot.jpg`, `senior_archivist.jpg`, `asset_drone.jpg`, `double_booked_4b.jpg`, `assistant_booking_coord.jpg`, `shotgun_boom_rig.jpg`, `lost_key_fob.jpg`, `emergency_coffee_stash.jpg`) are absent from both `/Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/` and all `/tmp/booking_wars_*` backups. It is unknown whether dedicated `.jpg` illustrations were ever generated for cards `bw-c-008`, `010`, `011`, `012`, `013`, `017`, `019`, `020`, `021`, and `022`, or if those 10 cards were only ever registered as placeholder paths in `cardArtworkRegistry.ts`.
2. **Physical Card Back / Original Designer Intent for Frozen `HOLD` Items (`Q1–Q7`):**
   - For the frozen `HOLD` mechanics (`DOODLE FRONT` `Q1`, `Senior Archivist Eleanor` `Q2`, `Forest of Century Stands` `Q3`, `Maya` `Q4`, Equipment host subtype restriction `Q5`, target subtype filters `Q6`, and `Broadcast 4K Camera Rig` printed text `Q7`), the intended canonical design remains awaiting Director decision.

---

## 8. Recommended Future Actions (Do NOT Implement in This Read-Only Audit)

1. **Resolve the 10 Missing Official Artwork Paths in `cardArtworkRegistry.ts` (When Authorized):**
   - Either supply the 10 missing `.jpg` artwork files in `public/assets/cards/art/` OR remove/comment the 10 non-existent file paths from `OFFICIAL_CARD_ARTWORK` in `src/ui/archive/cardArtworkRegistry.ts` so `resolveCardArtwork()` returns `null` directly without triggering 10 failed HTTP 404 image requests in the browser and 3D texture loader.
2. **Fix `normalizeRarity('RARE')` in `src/ui/archive/cardCompatibilityValidator.ts:442`:**
   - Map UI rarity `'RARE'` to `'DEPARTMENT_CHAIR'` (or only set `isSupervisorFlag` in `card_importer.ts` when `payload.isSupervisor === true` or the raw UI rarity is `'SUPERVISOR'`) so that imported `'RARE'` Work Study characters with explicit `isWorkStudy: true` / `subtype: 'WORK_STUDY'` are not falsely rejected as Supervisors by `validateImportedCard()`.
3. **Preserve `maxHealth` / `maxStamina` on `engineCardDefinition` in `cardCompatibilityValidator.ts:358-377`:**
   - Add `maxHealth: card.cardType === 'CHARACTER' ? cardMaxHealth : 0` and `maxStamina: card.cardType === 'CHARACTER' ? cardMaxHealth : 0` to `engineCardDefinition` in `CardCompatibilityValidator.validate()` for parity with `cardBridge.convertBuiltInToEngineCardDefinition()`.
4. **Disambiguate Duplicate Ability Names in `CANONICAL_ABILITY_CATALOG` (`src/engine/abilities.ts`):**
   - Give `ABILITY_DIRECT_REPAIR` (`'Direct Repair'`) and `ABILITY_EMERGENCY_FUNDING` (`'Emergency Funding'`) distinct `name` properties so they are not shadowed by `ABILITY_GAFFER_TAPE_PATCH` and `ABILITY_BUDGET_REALLOCATION`, and synchronize `finalAbility.customDescription` in `cardBridge.ts:326` when `abilityPrimaryValue` overrides `primaryValue`.
5. **Refine `getCardTypeDisplayName` in `src/ui/components/CardView.tsx:102` (Optional UI Polish):**
   - Pass card rarity/subtype or check `card.rarity === 'SUPERVISOR'` so Supervisor cards display `'Supervisor'` (and Faculty display `'Faculty'`) in the card header bar rather than `'Work Study'`.
6. **Maintain Freeze on All `HOLD` Items (`Q1–Q8`, `E-23`, `E-25`, `E-27`, `E-28`):**
   - Keep all frozen `HOLD` mechanics untouched until explicit Director rulings are issued.

---

## 9. Explicit Confirmation That No Existing Project Files Were Modified

I explicitly confirm that:
1. **Zero existing project source files, configuration files, test files, artwork assets, card definitions, abilities, stats, costs, rules, IndexedDB stores, localStorage keys, or existing `.md` reports were modified, touched, or deleted.**
2. **Zero Git/GitHub commands and zero browser launches were executed.**
3. **No decisions or changes were made regarding how `HOLD` mechanics should work.**
4. **Only this single authorized deliverable file (`/Users/stevensm/antigravity/Booking-Wars/STAGE8_SUBAGENT_CARD_REGISTRY_AUDIT.md`) was created.**
