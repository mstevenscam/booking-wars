# STAGE 9 PREPARATION — WORKSTREAM B: CARD CREATION SYSTEM & SCHEMA AUDIT

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workstream:** Agent B — Card Creation System and Dropdown Audit  
**Mode:** Strictly Read-Only Codebase & Schema Inspection  
**Authoritative Protocol:** [MULTI_AGENT_ENGINEERING_PROTOCOL.md](./MULTI_AGENT_ENGINEERING_PROTOCOL.md)

---

## 1. EXECUTIVE SUMMARY

To ensure the 36 new Official Set 1 cards use the **exact same underlying card-definition system, fields, dropdown options, validation rules, and engine-compatible options** available to imported cards, we audited the complete pipeline from the React creation modal down to the core TypeScript engine:

1. **Creation UI Modal:** [src/ui/archive/CreatePlayableCardModal.tsx](./src/ui/archive/CreatePlayableCardModal.tsx)
2. **Archive & Playable Types:** [src/ui/archive/types.ts](./src/ui/archive/types.ts) & [src/ui/types.ts](./src/ui/types.ts)
3. **Compatibility & Schema Validator:** [src/ui/archive/cardCompatibilityValidator.ts](./src/ui/archive/cardCompatibilityValidator.ts)
4. **Core Engine Card Importer:** [src/engine/card_importer.ts](./src/engine/card_importer.ts)
5. **UI-to-Engine Card Bridge:** [src/ui/archive/cardBridge.ts](./src/ui/archive/cardBridge.ts)
6. **Canonical Ability Catalog:** [src/engine/abilities.ts](./src/engine/abilities.ts)
7. **Core Engine State & Templates:** [src/engine/state.ts](./src/engine/state.ts)
8. **Live Match Bridge:** [src/ui/archive/matchBridge.ts](./src/ui/archive/matchBridge.ts)

---

## 2. COMPLETE FIELD & DROPDOWN SPECIFICATION (`CreatePlayableCardModal.tsx`)

### 2.1 Card Types (`CardType`)
Defined in [src/ui/types.ts](./src/ui/types.ts#L11) and rendered in [src/ui/archive/CreatePlayableCardModal.tsx](./src/ui/archive/CreatePlayableCardModal.tsx#L283-L294):

| Internal `CardType` Value | Creation Modal Dropdown Label (`CreatePlayableCardModal.tsx`) | Card Frame Badge Label (`CardView.tsx:44-57`) | Engine `CardDefinition.type` (`state.ts:24`) | Stat Behavior in Creation Modal |
| :--- | :--- | :--- | :--- | :--- |
| `'CHARACTER'` | **`Work Study`** | `Work Study` (or `Supervisor` if `rarity === 'SUPERVISOR'`, or `Faculty` if `subtype === 'FACULTY'`) | `'CHARACTER'` | `shiftCost: 0..10`, `attack: 0..10`, `health: 1..15` |
| `'INCIDENT'` | **`Webco (spell)`** | `Webco` | `'INCIDENT'` | `shiftCost: 0..10`, `attack` forced to `0` (disabled), `health` forced to `0` (disabled) |
| `'EQUIPMENT'` | **`Equipment`** | `Equipment` | `'EQUIPMENT'` | `shiftCost: 0..10`, `attack` (Attack Bonus): `0..10`, `health` (Health Bonus): `0..15` |
| `'POLICY'` | **`Policy`** | `Policy` | `'POLICY'` | `shiftCost: 0..10`, `attack` forced to `0` (disabled), `health` forced to `0` (disabled) |

---

### 2.2 Departments / Factions (`Department`)
Defined in [src/ui/types.ts](./src/ui/types.ts#L13) and rendered in [src/ui/archive/CreatePlayableCardModal.tsx](./src/ui/archive/CreatePlayableCardModal.tsx#L298-L310) and [src/ui/components/CardView.tsx](./src/ui/components/CardView.tsx#L30-L42):

| Internal `Department` Enum | Creation Modal Dropdown Label & Card Frame Display Label | Thematic Campus Identity |
| :--- | :--- | :--- |
| `'TECH'` | **`Student`** | Core student floor crew, camera/lighting/grip operators, Work Study synergy |
| `'ADMIN'` | **`Tech`** | Engineering, IT, AV maintenance, calibration, lanyard/credential defense |
| `'FACILITIES'` | **`Anti Workstudy`** | Strict rules enforcement, faculty/custodial inspection, debuffs, hazards, disruption |
| `'BOOKING'` | **`CHAOS`** | High-volatility scheduling disasters, double-bookings, caffeine crises, silence/removal |
| `'CHAOS'` | **`1/1`** | Wildcard campus anomalies, multi-department cross-synergy, extreme experimental plays |

> **Important Note on Engine `CardDefinition`:** The core engine `CardDefinition` ([src/engine/state.ts](./src/engine/state.ts#L106-L181)) does **not** store a `department` field (`department` is a UI/collection/deckbuilding property on `PlayableCardDefinition` and `GameViewCard`). However, `isWorkStudy` and `subtype` **are** passed into `CardDefinition` and `CardInstance` and are checked at runtime by Work Study abilities (`isWorkStudyCard()` in [src/engine/abilities.ts](./src/engine/abilities.ts#L502-L518)).

---

### 2.3 Rarity (`CardRarity`) & Character Classification (`subtype` / `isWorkStudy`)
Defined in [src/ui/types.ts](./src/ui/types.ts#L9) and [src/ui/archive/CreatePlayableCardModal.tsx](./src/ui/archive/CreatePlayableCardModal.tsx#L314-L325):

| Dropdown / Field | Available Values | How Classification Is Derived in `cardCompatibilityValidator.ts:338-355` |
| :--- | :--- | :--- |
| **`rarity` (Dropdown)** | `'COMMON'`, `'UNCOMMON'`, `'RARE'`, `'SUPERVISOR'` | Controls deck copy limit (`SUPERVISOR`: 1 per deck in Supervisor slot; all others: max 2 copies per title in the 29-card main deck). |
| **`subtype` (Derived / Built-In Property)** | `'WORK_STUDY' \| 'FACULTY' \| 'SUPERVISOR' \| 'NONE'` | **Not exposed as a separate dropdown in `CreatePlayableCardModal.tsx`.** Derived automatically by `cardCompatibilityValidator.ts`:<br>1. If `rarity === 'SUPERVISOR'` or `displayName` contains `'supervisor'` or `isSupervisor === true` -> `subtype: 'SUPERVISOR'`, `isSupervisor: true`, `isWorkStudy: false`.<br>2. Else if `subtype === 'FACULTY'` or `displayName` contains `'Prof.'` or `keywords` includes `'Tenured Immunity'` -> `subtype: 'FACULTY'`, `isWorkStudy: false`.<br>3. Else for any `CHARACTER` (unless `isWorkStudy === false` explicitly) -> `subtype: 'WORK_STUDY'`, `isWorkStudy: true`.<br>4. For `INCIDENT`, `EQUIPMENT`, `POLICY` -> `subtype: 'NONE'`, `isWorkStudy: false`. |

---

### 2.4 Shift Costs, Attack, and Health Bounds

| Property | `CreatePlayableCardModal.tsx` UI Bound | `cardCompatibilityValidator.ts` Rule | `card_importer.ts` Engine Rule |
| :--- | :--- | :--- | :--- |
| **`shiftCost`** | Integer `0` to `10` (`min="0" max="10"`) | `typeof shiftCost === 'number' && !isNaN(shiftCost) && shiftCost >= 0` | Integer `0` to `10` (`card_importer.ts:141`) |
| **`attack` (`efficiency`)** | `CHARACTER`: `0..10`<br>`EQUIPMENT`: `0..10` (Attack Bonus)<br>`INCIDENT` / `POLICY`: `0` (disabled) | `CHARACTER`: `>= 0`<br>`EQUIPMENT`: maps `card.attack` to `equipmentAttackBonus` | `CHARACTER`: Integer `0..12` (`card_importer.ts:158`) |
| **`health` (`stamina`)** | `CHARACTER`: `1..15`<br>`EQUIPMENT`: `0..15` (Health Bonus)<br>`INCIDENT` / `POLICY`: `0` (disabled) | `CHARACTER`: `>= 1`<br>`EQUIPMENT`: maps `card.health` to `equipmentHealthBonus` | `CHARACTER`: Integer `1..15` (`card_importer.ts:192`) |

---

### 2.5 Supported Functional Keywords (`keywords: string[]`)
In `CreatePlayableCardModal.tsx:373-379`, keywords are entered as a comma-separated string (`e.g. Front Desk Guard, Rush`). During conversion ([src/ui/archive/cardCompatibilityValidator.ts](./src/ui/archive/cardCompatibilityValidator.ts#L254-L260) and [src/engine/state.ts](./src/engine/state.ts#L1036-L1051)), the engine recognizes **4 functional boolean keywords**:

| Canonical Keyword Name | Legacy / Alias Matches Recognized | Engine Property Set on `CardDefinition` & `CardInstance` | Authoritative Gameplay Effect |
| :--- | :--- | :--- | :--- |
| **`Front Desk Guard`** | Any keyword containing `'guard'` (case-insensitive) or `'Staging Order 1'` | `isFrontDeskGuard: true` | Enemy characters must attack a character with `Front Desk Guard` before attacking non-Guard characters or Player Health (`combat.ts:59-83`). Also works on `EQUIPMENT` (`combat.ts:555-558` grants `isFrontDeskGuard` to the host character). |
| **`Rush`** | Any keyword containing `'rush'` (case-insensitive) | `isRush: true` | If deployed directly to the active floor (or deployed on the current turn), may attack **enemy characters** immediately (`canAttackCharactersThisTurn`), but **cannot** attack enemy Player Health on the turn it deploys (`combat.ts:39-57`). |
| **`First Responder`** | Any keyword containing `'first responder'` (case-insensitive) | `isFirstResponder: true` | Can attack enemy characters **or** enemy Player Health on the turn it deploys (`combat.ts:35-48`). *(Note: Characters normally enter the Booking Queue for 1 turn unless fast-tracked).* |
| **`Infiltration`** | Any keyword containing `'infiltration'` (case-insensitive) | `isInfiltration: true` | Ignores enemy `Front Desk Guard` restrictions when declaring attacks (`combat.ts:62-64`). |

*(Non-functional flavor/classification keywords in `CARD_LIBRARY` include `'Tenured Immunity'`, which marks a character as `FACULTY` / non-Work-Study in `cardCompatibilityValidator.ts:346`, and `'Staging Order 2'`, which has no distinct engine rule).*

---

## 3. COMPLETE ABILITY CATALOG, TRIGGERS & TARGETING OPTIONS

### 3.1 Supported Ability Triggers (`AbilityTrigger`)
Defined in [src/engine/abilities.ts](./src/engine/abilities.ts#L14-L21) and validated in [src/engine/card_importer.ts](./src/engine/card_importer.ts#L28-L35):

| `AbilityTrigger` | When It Executes in the Engine | Compatible Card Types |
| :--- | :--- | :--- |
| **`ON_PLAY`** | Immediately when the card is played from hand in `executeAction('PLAY_CARD')` (`actions.ts:144-420`). For `CHARACTER`, fires while entering the Booking Queue (or Active Zone if fast-tracked). For `INCIDENT`, `EQUIPMENT`, and `POLICY`, fires immediately upon resolution. | `CHARACTER`, `INCIDENT`, `EQUIPMENT`, `POLICY` |
| **`ON_DEPLOY`** | When a character moves from the `bookingQueue` to the `activeBookingZone` during `advanceQueueAndRefreshTurnState` at the start of the owner's Shift (`turn_manager.ts:98-115`), or immediately if fast-tracked via `fastTrackIds`. | `CHARACTER` |
| **`ON_ATTACK`** | When an active character declares an attack in `resolveCombat()` before combat damage is exchanged (`combat.ts:108-127`). | `CHARACTER`, `EQUIPMENT` (if granted to host) |
| **`ON_CLOCK_OUT`** | When an active character's Health reaches `<= 0` and it is moved to the `archiveZone` in `processClockOuts()` (`combat.ts:456-486`). | `CHARACTER` |
| **`START_OF_SHIFT`** | At the start of the owner's Shift during `startTurn()` for all active characters in `activeBookingZone` (`turn_manager.ts:138-153`). | `CHARACTER`, `SUPERVISOR` |
| **`END_OF_SHIFT`** | At the end of the owner's Shift during `endTurn()` for all active characters in `activeBookingZone`, equipped items (`equippedItems`), active Policies (`activePolicies`), and the player's Supervisor (`turn_manager.ts:331-428`). | `CHARACTER`, `EQUIPMENT`, `POLICY`, `SUPERVISOR` |
| **`PASSIVE_AURA`** | Checked continuously or applied on play/equip (e.g., `ABILITY_DIVINE_LANYARD` sets `hasLanyardProtection = true` on `ON_PLAY` / equip; `ABILITY_SYSTEM_LOCKDOWN` applies `COST_AURA_PENALTY`). | `CHARACTER`, `EQUIPMENT`, `POLICY`, `SUPERVISOR` |

---

### 3.2 Supported Target Filters (`TargetFilter`) & Manual Targeting Modes
Defined in [src/engine/abilities.ts](./src/engine/abilities.ts#L45-L60) and resolved in `resolveAbilityTarget()` ([src/engine/abilities.ts](./src/engine/abilities.ts#L527-L699)):

| `TargetFilter` | Manual vs. Automatic (`requiresManualTarget`) | Engine Resolution Behavior (`resolveAbilityTarget`) |
| :--- | :--- | :--- |
| `'NONE'` | Automatic (`false`) | Global or player-level effect (draw cards, gain Shift, summon token). |
| `'SELF'` | Automatic (`false`) *(except on `INCIDENT`, where Decision B Option 1A normalizes `SELF` -> `ANY_FRIENDLY_CHARACTER` + `requiresManualTarget: true`)* | Targets the source character (`EQUIPMENT` with `SELF` targets its equipped host character). |
| `'ANY_CHARACTER'` | Manual (`true`) or Automatic fallback | Targets `context.selectedTargetId` from either player's `activeBookingZone` (falls back to first enemy or friendly character if AI/unselected). |
| `'ANY_FRIENDLY_CHARACTER'` | Manual (`true`) or Automatic fallback | Targets `context.selectedTargetId` in owner's `activeBookingZone` (falls back to damaged friendly or highest-attack friendly). |
| `'ANY_ENEMY_CHARACTER'` | Manual (`true`) or Automatic fallback | Targets `context.selectedTargetId` in opponent's `activeBookingZone` (falls back to highest-attack enemy). |
| `'FRIENDLY_WORK_STUDY'` | Manual (`true`) or Automatic fallback | Targets `context.selectedTargetId` in owner's `activeBookingZone` that passes `isWorkStudyCard(c)` (`abilities.ts:502-518`). |
| `'ENEMY_SUPERVISOR'` | Automatic (`false`) or Manual (`OPPONENT_SUPERVISOR`) | Directly targets opponent's Player Health (`player.health`). |
| `'FRIENDLY_SUPERVISOR'` | Automatic (`false`) | Directly targets owner's Player Health (`player.health`). |
| `'ALL_CHARACTERS'` | Automatic (`false`) | Hits every character in both players' `activeBookingZone`. |
| `'ALL_FRIENDLY_CHARACTERS'` | Automatic (`false`) | Hits every character in owner's `activeBookingZone`. |
| `'ALL_ENEMY_CHARACTERS'` | Automatic (`false`) | Hits every character in opponent's `activeBookingZone`. |
| `'ALL_FRIENDLY_WORK_STUDY'` | Automatic (`false`) | Hits every character in owner's `activeBookingZone` that passes `isWorkStudyCard(c)`. |
| `'RANDOM_ENEMY_CHARACTER'` | Automatic (`false`) | Selects a deterministic/seeded random character in opponent's `activeBookingZone`. |
| `'ENEMY_EQUIPMENT'` | Manual (`true` -> selects enemy character carrying equipment) or Automatic fallback | Removes attached equipment from the selected enemy character (or first equipped enemy character). |

---

### 3.3 Complete Canonical Ability Catalog (`CANONICAL_ABILITY_CATALOG` — All 34 Entries)

A critical finding of the Agent B audit is that [src/engine/abilities.ts](./src/engine/abilities.ts) divides the **34 canonical abilities** across three exports:
1. **`OFFICIAL_ABILITIES_CATALOG` (21 abilities):** Imported by `CreatePlayableCardModal.tsx:30` and shown in the UI dropdown today.
2. **`NEW_OFFICIAL_ABILITIES_CATALOG` (8 abilities):** Added in Stage 7 for Official cards (`Helping Hand`, `Graduating`, `Acting student`, `Work BFF`, `Timbits`, `Redbull Chug`, `Rabbit in a hat`, `Vac Time`), included in `ALL_OFFICIAL_ABILITIES_CATALOG` and `CANONICAL_ABILITY_CATALOG`, and accepted by `cardCompatibilityValidator.ts`, **but currently missing from the `CreatePlayableCardModal.tsx` dropdown** because line 30 imports `OFFICIAL_ABILITIES_CATALOG` instead of `ALL_OFFICIAL_ABILITIES_CATALOG`.
3. **Engine-Only `CANONICAL_ABILITY_CATALOG` Entries (5 abilities):** Fully implemented in `CANONICAL_ABILITY_CATALOG` and `executeAbility()`, accepted by `cardCompatibilityValidator.ts`, but not listed in `OFFICIAL_ABILITIES_CATALOG`.

| # | `abilityId` | Official Name (`name`) | Category | Trigger | Effect Type | Target Filter | Manual Target? | Primary / Secondary Value | Printed Description & Engine Execution | In `CreatePlayableCardModal` Dropdown? |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :-: | :-: | :--- | :-: |
| **1** | `ABILITY_HOT_LIGHTS` | **Cap Stone Order** | Offensive | `ON_PLAY` | `DAMAGE_ALL_CHARACTERS` | `ALL_CHARACTERS` | No | `2` | Deals 2 damage to ALL characters on the floor. | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **2** | `ABILITY_FEEDBACK_SPIKE` | **Spotify Take over** | Offensive | `ON_PLAY` | `DAMAGE_TARGET` | `ANY_CHARACTER` | **Yes** | `3` | Deals 3 damage to a target character. | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **3** | `ABILITY_UNATTENDED_RODENT` | **NO shift coverage** | Offensive | `ON_CLOCK_OUT` | `DAMAGE_TARGET` | `RANDOM_ENEMY_CHARACTER` | No | `2` | Deals 2 damage to a random enemy character when clocked out. | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **4** | `ABILITY_OVERLOAD_CIRCUIT` | **Lost the Key** | Offensive | `ON_PLAY` | `DAMAGE_ALL_ENEMIES` | `ALL_ENEMY_CHARACTERS` | No | `1` | Deals 1 damage to all enemy characters. | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **5** | `ABILITY_CABLE_WHIP` | **Late Return** | Offensive | `ON_ATTACK` | `DAMAGE_TARGET` | `ENEMY_SUPERVISOR` | No | `1` | Deals 1 damage to the enemy Player Health when attacking. | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **6** | `ABILITY_STAGE_HAZARD` | **Tangled Sandbag** | Offensive | `END_OF_SHIFT` | `DAMAGE_TARGET` | `RANDOM_ENEMY_CHARACTER` | No | `1` | Deals 1 damage to a random enemy character at the end of your shift. | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **7** | `ABILITY_COFFEE_BREAK` | **Red bull** | Defensive | `ON_PLAY` | `CONDITIONAL_RESTORE_IF_UNDAMAGED` | `SELF` *(normalized to `ANY_FRIENDLY_CHARACTER` on `INCIDENT`)* | No *(Yes on `INCIDENT`)* | `2` | Restores 2 Health if the character took no damage last turn. | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **8** | `ABILITY_DIVINE_LANYARD` | **Successful scan** | Defensive | `PASSIVE_AURA` | `APPLY_BUFFER` | `SELF` | No | `1` | Blocks the first incoming damage (`hasLanyardProtection: true`; on `CHARACTER`, also grants `+1` Health buffer on `ON_PLAY`). | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **9** | `ABILITY_EMERGENCY_STASH` | **Timmy Run** | Defensive | `ON_PLAY` | `APPLY_BUFFER` | `ALL_FRIENDLY_CHARACTERS` | No | `2` | Grants +2 Health buffer to all friendly characters. | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **10** | `ABILITY_GAFFER_PATCH` | **Booked Out** | Defensive | `ON_PLAY` | `RESTORE_STAMINA` | `ANY_FRIENDLY_CHARACTER` | **Yes** | `3` | Restores 3 Health to a friendly character. | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **11** | `ABILITY_BENCH_TEST` | **Clear Checkout** | Defensive | `END_OF_SHIFT` | `RESTORE_STAMINA` | `ALL_FRIENDLY_CHARACTERS` | No | `1` | Restores 1 Health to all friendly characters at the end of your shift. | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **12** | `ABILITY_FIRST_AID_KIT` | **First Aid Kit** | Defensive | `ON_PLAY` | `RESTORE_STAMINA` | `FRIENDLY_SUPERVISOR` | No | `3` | Restores 3 Health to your Player Health. | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **13** | `ABILITY_EXPRESS_CHECKOUT` | **Express Checkout** | Support | `ON_DEPLOY` | `DRAW_CARDS` | `NONE` | No | `1` | Draw 1 card when this character deploys from the Queue. | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **14** | `ABILITY_FAST_TRACK` | **Fast Track** | Support | `ON_PLAY` | `GAIN_TEMP_SHIFT` | `NONE` | No | `1` | Gain 1 temporary Shift point this turn. *(HOLD E-28 note: immediate queue bypass is handled separately via `fastTrackIds`).* | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **15** | `ABILITY_INTERN_SURGE` | **Shadowing** | Support | `ON_PLAY` | `SUMMON_TOKEN` | `NONE` | No | `1` | Summons a 1/1 Work Study Intern to the Booking Queue. | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **16** | `ABILITY_DOUBLE_BOOKED` | **Shift Help** | Support | `ON_PLAY` | `GAIN_TEMP_SHIFT` | `NONE` | No | `2` | Gain 2 temporary Shift points this turn. | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **17** | `ABILITY_CLIPBOARD_AUDIT` | **Equipment Audit** | Support | `START_OF_SHIFT` | `DRAW_CARDS` | `NONE` | No | `1` | Draw 1 card at the start of your shift. | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **18** | `ABILITY_MORALE_BOOST` | **Pay day** | Support | `ON_PLAY` | `BUFF_ALL_FRIENDLY_ATTACK` | `ALL_FRIENDLY_CHARACTERS` | No | `+1` | Grants +1 Attack to all friendly characters this shift (`temporaryAttackBuff`). | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **19** | `ABILITY_SYSTEM_LOCKDOWN` | **Stop Threat** | Disruption | `PASSIVE_AURA` | `COST_AURA_PENALTY` | `NONE` | No | `1` | Enemy Incidents cost 1 more Shift while active. *(Engine note: currently a no-op stub in `executeAbility` at `abilities.ts:942-944`).* | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **20** | `ABILITY_CABLE_TANGLE` | **Untidy Return** | Disruption | `ON_PLAY` | `DEBUFF_TARGET_ATTACK` | `ANY_ENEMY_CHARACTER` | **Yes** | `2` | Reduces a target enemy character's Attack by 2 this shift (`temporaryAttackBuff -= 2`). | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **21** | `ABILITY_ROOT_CAUSE_ANALYSIS` | **Pin Access Removed** | Disruption | `ON_PLAY` | `SILENCE_TARGET` | `ANY_ENEMY_CHARACTER` | **Yes** | `1` | Silences a target enemy character, removing all abilities, keywords, and buffs. | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **22** | `ABILITY_CONFISCATE_GEAR` | **Gear Return** | Disruption | `ON_PLAY` | `DESTROY_EQUIPMENT` | `ENEMY_EQUIPMENT` | **Yes** | `1` | Destroys attached equipment on an enemy character and strips its stat/keyword bonuses. | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **23** | `ABILITY_FALSE_FIRE_ALARM` | **Shift Exchange** | Disruption | `ON_PLAY` | `RETURN_TO_QUEUE` | `ANY_ENEMY_CHARACTER` | **Yes** | `1` | Removes a target enemy character from the floor (`archiveZone` + `processClockOuts`). | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **24** | `ABILITY_RED_TAPE` | **No Renewal** | Disruption | `ON_ATTACK` | `DEBUFF_TARGET_ATTACK` | `ANY_ENEMY_CHARACTER` | No | `1` | Reduces the defending character's Attack by 1 when attacking. | Yes (`OFFICIAL_ABILITIES_CATALOG`) |
| **25** | `ABILITY_HELPING_HAND` | **Helping Hand** | Support | `ON_PLAY` | `MODIFY_TARGET_STATS` | `FRIENDLY_WORK_STUDY` | **Yes** | `+2` / `+2` | Give a friendly Work Study card +2/+2 permanently. | In `NEW_OFFICIAL_ABILITIES_CATALOG` (Valid in validator/engine; hidden in modal dropdown) |
| **26** | `ABILITY_GRADUATING` | **Graduating** | Disruption | `ON_PLAY` | `MODIFY_TARGET_STATS` | `ANY_CHARACTER` | **Yes** | `-1` / `-1` | Give a character -1/-1 permanently (clocks out if Health reaches `<= 0`). | In `NEW_OFFICIAL_ABILITIES_CATALOG` (Valid in validator/engine; hidden in modal dropdown) |
| **27** | `ABILITY_ACTING_STUDENT` | **Acting student** | Support | `ON_PLAY` | `MODIFY_TARGET_STATS` | `FRIENDLY_WORK_STUDY` | **Yes** | `+1` / `+2` | Give a friendly Work Study card +1/+2 permanently. | In `NEW_OFFICIAL_ABILITIES_CATALOG` (Valid in validator/engine; hidden in modal dropdown) |
| **28** | `ABILITY_WORK_BFF` | **Work BFF** | Support | `ON_PLAY` | `BUFF_ALL_FRIENDLY_STATS` | `ALL_FRIENDLY_WORK_STUDY` | No | `+1` / `+1` | Give all friendly Work Study cards +1/+1 permanently. | In `NEW_OFFICIAL_ABILITIES_CATALOG` (Valid in validator/engine; hidden in modal dropdown) |
| **29** | `ABILITY_TIMBITS` | **Timbits** | Defensive | `ON_PLAY` | `RESTORE_STAMINA` | `ALL_FRIENDLY_CHARACTERS` | No | `2` | Restore 2 Health to all friendly characters. | In `NEW_OFFICIAL_ABILITIES_CATALOG` (Valid in validator/engine; hidden in modal dropdown) |
| **30** | `ABILITY_REDBULL_CHUG` | **Redbull Chug** | Offensive | `ON_PLAY` | `MODIFY_TARGET_STATS` | `ANY_CHARACTER` | **Yes** | `+2` / `-1` | Give a character +2 Attack and -1 Health (temporary `+2` Attack / `-1` Health this shift). | In `NEW_OFFICIAL_ABILITIES_CATALOG` (Valid in validator/engine; hidden in modal dropdown) |
| **31** | `ABILITY_RABBIT_IN_A_HAT` | **Rabbit in a hat** | Support | `ON_PLAY` | `DRAW_CARDS` | `NONE` | No | `1` | Draw 1 card. | In `NEW_OFFICIAL_ABILITIES_CATALOG` (Valid in validator/engine; hidden in modal dropdown) |
| **32** | `ABILITY_VAC_TIME` | **Vac Time** | Defensive | `ON_PLAY` | `RESTORE_STAMINA` | `FRIENDLY_SUPERVISOR` | No | `3` | Restore 3 Health to your Player Health. | In `NEW_OFFICIAL_ABILITIES_CATALOG` (Valid in validator/engine; hidden in modal dropdown) |
| **33** | `ABILITY_DIRECT_REPAIR` / `ABILITY_BUDGET_REALLOCATION` / `ABILITY_FADER_CORRODER` / `ABILITY_EXECUTIVE_EXEMPTION` | **Direct Repair / Budget Reallocation / Fader Corroder / Executive Exemption** | Engine Legacy Aliases | `ON_PLAY` / `ON_CLOCK_OUT` | `RESTORE_STAMINA` (`3`) / `GAIN_TEMP_SHIFT` (`1`) / `DAMAGE_TARGET` (`2`) / `APPLY_BUFFER` (`2`) | Various | Variable | `1..3` | Legacy internal aliases in `CANONICAL_ABILITY_CATALOG` (`abilities.ts:368-425`). | Engine-only (`CANONICAL_ABILITY_CATALOG`) |
| **34** | `ABILITY_TELEPHOTO_ZOOM` / `ABILITY_HEAVY_RIGGING` / `ABILITY_ASSET_TAG_INTERROGATION` / `ABILITY_STRICT_AUDIT` | **Telephoto Zoom / Heavy Rigging / Asset Tag Interrogation / Strict Audit** | Engine Equipment & Policy Presets | `ON_PLAY` / `ON_ATTACK` | `BUFF_ALL_FRIENDLY_ATTACK` (`+2` self) / `APPLY_BUFFER` (`+3` self) / `DEBUFF_TARGET_ATTACK` (`-1`) / `DAMAGE_ALL_CHARACTERS` (`1`) | `SELF` / `ANY_ENEMY_CHARACTER` / `ALL_CHARACTERS` | No | `1..3` | Legacy equipment/policy presets in `CANONICAL_ABILITY_CATALOG` (`abilities.ts:430-487`). | Engine-only (`CANONICAL_ABILITY_CATALOG`) |

> **Total Distinct Catalog Entries in `CANONICAL_ABILITY_CATALOG`:** 37 keys (21 in `OFFICIAL_ABILITIES_CATALOG` + 8 in `NEW_OFFICIAL_ABILITIES_CATALOG` + 8 legacy/equipment/policy keys). Of these, **36 of 37** execute real state transitions in `executeAbility()`; only `ABILITY_SYSTEM_LOCKDOWN` (`COST_AURA_PENALTY`) is currently a no-op stub (`abilities.ts:942-944`).

---

## 4. ARTWORK & PRESENTATION FIELDS (`PlayableCardDefinition` vs `GameViewCard`)

In [src/ui/archive/types.ts](./src/ui/archive/types.ts#L106-L154), every `PlayableCardDefinition` carries:
- `sourceArchiveId: string` — Links back to the `HistoricalCardArchive` record.
- `frontAssetId?: string` & `backAssetId?: string` — Binary asset keys in `archive_binaries` (resolved to Object URLs or data URLs by `cardBridge.ts:52-100`).
- `artworkPositioning?: CardArtworkPositioning`:
  - `scale: number` (`0.5` to `3.0`, default `1.0`)
  - `offsetX: number` (`-100` to `100` %, default `0`)
  - `offsetY: number` (`-100` to `100` %, default `0`)
- `preferFullCardArtwork?: boolean` — Defaults to `true` in `CreatePlayableCardModal.tsx:96`. When `true`, `CardView.tsx` renders the scan in **Full-Card Bleed Mode** (`full-bleed-scan-card`) with a compact metadata badge overlay rather than cropping the scan into the small portrait window.

---

## 5. PIPELINE DIFFERENCES: IMPORTED CARDS vs. OFFICIAL CARDS

We audited [src/ui/archive/cardBridge.ts](./src/ui/archive/cardBridge.ts) and [src/ui/archive/cardCompatibilityValidator.ts](./src/ui/archive/cardCompatibilityValidator.ts) side by side to identify every structural difference between:
- **`PlayableCardDefinition`** (Imported cards stored in IndexedDB `playable_definitions`)
- **`GameViewCard`** (Built-in Official cards in `CARD_LIBRARY` + UI presentation wrapper)
- **`CardDefinition`** (Core engine definition in `src/engine/state.ts`)
- **`BaseCardTemplate`** (Engine battlefields/test template in `src/engine/state.ts:897`)
- **`CardInstance`** (Live in-match instance in `src/engine/state.ts:199`)

| Dimension | Imported Card Pipeline (`PlayableCardDefinition` -> `cardCompatibilityValidator.ts`) | Built-In Official Card Pipeline (`CARD_LIBRARY` `GameViewCard` -> `cardBridge.ts:288-408`) | Stage 9 Alignment Recommendation |
| :--- | :--- | :--- | :--- |
| **Ability Lookup Key** | Looks up strictly by `card.abilityId` (`CANONICAL_ABILITY_CATALOG[card.abilityId]`). | Looks up by `builtIn.abilityName` case-insensitively across `CANONICAL_ABILITY_CATALOG` values (`cardBridge.ts:316-321`). | Every Stage 9 Official card should define **both** `abilityId` (canonical key) and `abilityName` (exact catalog `name`) so both pipelines resolve identically. |
| **Custom Primary Value Override (`abilityPrimaryValue`)** | **Not supported** in `CreatePlayableCardModal.tsx`; uses the preset's `primaryValue` from `CANONICAL_ABILITY_CATALOG`. | Supported via `builtIn.abilityPrimaryValue` override in `cardBridge.ts:326` (used by `Late Fines` to override `2` -> `3`). | Stage 9 Official Set 1 designs should use **exact canonical `primaryValue` and `secondaryValue` numbers** from `CANONICAL_ABILITY_CATALOG` so they require zero custom overrides. |
| **Classification (`subtype` & `isWorkStudy`)** | Auto-derived in `cardCompatibilityValidator.ts:338-355` (`SUPERVISOR` if `rarity === 'SUPERVISOR'`; `FACULTY` if `Prof.` or `Tenured Immunity`; otherwise `WORK_STUDY`). | Explicit on `GameViewCard` (`subtype: 'WORK_STUDY' \| 'FACULTY' \| 'SUPERVISOR'`, `isWorkStudy: boolean`, `isSupervisor: boolean`). | Stage 9 Official cards should set explicit `subtype`, `isWorkStudy`, and `isSupervisor` fields that **also** obey the `cardCompatibilityValidator.ts` derivation rules. |
| **Injured Start (`maxHealth > health`) & Initial `staminaBuffer`** | **Not exposed** in `CreatePlayableCardModal.tsx` (`maxHealth` always equals `health`, `staminaBuffer` starts at `0`). | Supported on `GameViewCard` (`maxHealth`, `staminaBuffer`, `isBuffered`) for Decision C (`Maya` starting at `2/5` Health). | Stage 9 Official Set 1 cards should start at full Health (`health === maxHealth`, `staminaBuffer: 0`), matching imported card creation rules. |
| **New Official Abilities (`NEW_OFFICIAL_ABILITIES_CATALOG`)** | Validated by `cardCompatibilityValidator.ts` (`CANONICAL_ABILITY_CATALOG`), **but omitted from the `<select>` dropdown in `CreatePlayableCardModal.tsx:30`** (which imports `OFFICIAL_ABILITIES_CATALOG` instead of `ALL_OFFICIAL_ABILITIES_CATALOG`). | Fully supported via `CANONICAL_ABILITY_CATALOG`. | In Stage 9 implementation (when authorized), changing `CreatePlayableCardModal.tsx:30` from `OFFICIAL_ABILITIES_CATALOG` to `ALL_OFFICIAL_ABILITIES_CATALOG` exposes all 29 official presets to both workflows. |
| **Rarity Validation Mapping (`RARE` -> `SUPERVISOR`)** | `cardCompatibilityValidator.ts:442` maps `RARE` to `'SUPERVISOR'` when calling `validateImportedCard()`, because `VALID_RARITIES` in `card_importer.ts:24` only lists `['COMMON', 'UNCOMMON', 'SUPERVISOR']` (missing `'RARE'`). | Built-in cards bypass `validateImportedCard()` and map directly in `convertBuiltInToEngineCardDefinition()`. | When authorized in Stage 9, adding `'RARE'` to `VALID_RARITIES` in `src/engine/card_importer.ts:24` removes the `'RARE' -> 'SUPERVISOR'` workaround. |
