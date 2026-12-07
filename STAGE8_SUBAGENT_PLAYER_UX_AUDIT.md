# BOOKING WARS — STAGE 8 SUBAGENT ASSIGNMENT C: FIRST-TIME PLAYER AND USABILITY REVIEW (`STAGE8_SUBAGENT_PLAYER_UX_AUDIT.md`)

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Audit Specialist:** `@inv-player-ux` (Independent Read-Only First-Time Player & Usability Review Agent)  
**Audit Date:** 2026-11-23  
**Access Mode:** **STRICTLY READ-ONLY** (`0` existing project files modified; `0` browser sessions launched; `0` Git/GitHub commands executed)

---

## 1. INVESTIGATION SCOPE

This report presents an independent, first-time player usability and commercial-readiness review of **BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE** (Assignment C). Evaluating the application from the perspective of a player launching the game for the first time with zero developer context, this investigation audits:

1. **Main Menu, Match Launch & Deck Selection:** Clarity of entry points, card headings, status indicators, and the New Game Launch Modal.
2. **Card Readability & Terminology Consistency:** Department labels (`getDepartmentDisplayName` mappings such as `CHAOS -> "1/1"`), card classification labels (`Work Study`, `Webco`, `Equipment`, `Policy`), foil/shimmer states, exhaustion states in browse views (`Prof. Hendershot` appearing dimmed and locked `"ON BREAK"` in the Collection and Deck Builder), and text truncation on compact cards.
3. **Understanding Core Stats (`Attack`, `Health`, `Buffer`, and `Player Health`):** Consistency of stat medallions colors, tooltips, and floating damage popups (`EST.` / `EST. (MOCK DEMO)`).
4. **Understanding `Shift` and `Shift Length`:** Clarity of the 10-socket `ShiftCrystals` resource tray, card cost gems, and turn-phase progression (`START SHIFT` -> `NEXT PHASE` -> `END TURN`).
5. **Understanding the Booking Queue & `RESERVE`:** Discoverability of the queue discount mechanic, ticket countdown badges, and the `RESERVE (<cost> SH)` control.
6. **Understanding Deployment and Combat:** Resting/summoning sickness (`ZZZ` vs `ON BREAK`), `Front Desk Guard` (Taunt), `Direct Strike` vs minion combat, and `pendingDecision` target selection overlays.
7. **Understanding `Incidents` (`Webco`), `Policies`, and `Equipment`:** How players distinguish and play non-character cards (`AUTHORIZE` pill, equipment host attachment, max-2 gear capacity, active policy badges).
8. **Understanding AI Opponent Actions & Match Conclusion (`SHIFT VICTORY` / `SHIFT CITATION`):** Visibility of what the AI opponent played or targeted during its turn, and post-match feedback.
9. **Prototype, Beta, Unwired, and Developer-Diagnostic Artifacts:** Audit of exposed prototype chrome (`V1 Visual`, `[DEMO MODE]`, `Reset Demo`, `Load Demonstration Battlefield (Demo Mode)`, `Sim Diagnostics` drawer, `EST. (MOCK DEMO)`, unwired `SettingsScreen` toggles, and `Rules & Architecture` developer command center).

---

## 2. FILES AND DIRECTORIES INSPECTED (INCLUDING SCREENSHOTS REVIEWED)

### 2.1 Player-Facing UI Source Files Inspected
- [`src/App.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/App.tsx) (Lines 1–200)
- [`src/index.css`](file:///Users/stevensm/antigravity/Booking-Wars/src/index.css) (Lines 1–1772)
- [`src/ui/settingsService.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/settingsService.ts) (Lines 1–111)
- [`src/ui/mock_controller.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts) (Lines 1–800)
- [`src/ui/archive/matchBridge.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/matchBridge.ts) (Lines 1–1885)
- [`src/ui/screens/MainMenuScreen.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/MainMenuScreen.tsx) (Lines 1–575)
- [`src/ui/screens/BattlefieldScreen.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx) (Lines 1–2775)
- [`src/ui/screens/DeckBuilderScreen.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/DeckBuilderScreen.tsx) (Lines 1–1045)
- [`src/ui/screens/CardCollectionScreen.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/CardCollectionScreen.tsx) (Lines 1–558)
- [`src/ui/screens/CardArchiveScreen.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/CardArchiveScreen.tsx) (Lines 1–902)
- [`src/ui/screens/SettingsScreen.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/SettingsScreen.tsx) (Lines 1–229)
- [`src/ui/screens/CommandCenterScreen.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/CommandCenterScreen.tsx) (Lines 1–1452)
- [`src/ui/components/TopNavigation.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/TopNavigation.tsx) (Lines 1–136)
- [`src/ui/components/CardView.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardView.tsx) (Lines 1–427)
- [`src/ui/components/BoardMinionTile.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/BoardMinionTile.tsx) (Lines 1–356)
- [`src/ui/components/CardArtFallback.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardArtFallback.tsx) (Lines 1–258)
- [`src/ui/components/HandFan.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/HandFan.tsx) (Lines 1–178)
- [`src/ui/components/QueueConveyor.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/QueueConveyor.tsx) (Lines 1–187)
- [`src/ui/components/HeroPortrait.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/HeroPortrait.tsx) (Lines 1–168)
- [`src/ui/components/EndTurnButton.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/EndTurnButton.tsx) (Lines 1–66)
- [`src/ui/components/ShiftCrystals.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/ShiftCrystals.tsx) (Lines 1–68)
- [`src/ui/components/CardInspectorModal.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardInspectorModal.tsx) (Lines 1–306)

### 2.2 Verification Reports Inspected
- [`MULTI_AGENT_ENGINEERING_PROTOCOL.md`](file:///Users/stevensm/antigravity/Booking-Wars/MULTI_AGENT_ENGINEERING_PROTOCOL.md)
- [`FRESH_MATCH_GAMEPLAY_TEST_REPORT.md`](file:///Users/stevensm/antigravity/Booking-Wars/FRESH_MATCH_GAMEPLAY_TEST_REPORT.md)
- [`STAGE8_CLEAN_PROFILE_VERIFICATION.md`](file:///Users/stevensm/antigravity/Booking-Wars/STAGE8_CLEAN_PROFILE_VERIFICATION.md)
- [`STAGE8_ARTWORK_RECOVERY_REPORT.md`](file:///Users/stevensm/antigravity/Booking-Wars/STAGE8_ARTWORK_RECOVERY_REPORT.md)
- [`STAGE8_RESPONSIVE_VERIFICATION.md`](file:///Users/stevensm/antigravity/Booking-Wars/STAGE8_RESPONSIVE_VERIFICATION.md)

### 2.3 Captured Live Browser Screenshots Inspected (Read-Only via `read_file`)
1. [`ad57163f-bafb-4ac4-a5b5-76f05f790751/final_step_51.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/ad57163f-bafb-4ac4-a5b5-76f05f790751/final_step_51.png) — Clean-profile 2D Battlefield (Turn 5, `1440×900`, showing 2D minion tiles with missing-art SVG fallbacks and truncated titles, 3-card HandFan, `END TURN / OPERATIONAL ACTION` Time Clock, and bottom-right Sim Diagnostics icon).
2. [`5cc36d8e-5958-4fd8-9218-605857499395/final_step_13.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/5cc36d8e-5958-4fd8-9218-605857499395/final_step_13.png) — Clean-profile Card Collection screen (`1440×900`, showing `1/1`, `ANTI WORKSTUDY`, `TECH`, `CHAOS`, `STUDENT` department labels, `WEBCO` card type, and `Prof. Hendershot` dimmed behind an `"ON BREAK"` lock overlay in the Collection binder).
3. [`54560d89-e42c-4271-b41a-d7496839e250/final_step_69.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/54560d89-e42c-4271-b41a-d7496839e250/final_step_69.png) — Responsive 2D Battlefield at `900×700` (Turn 4, showing `WEBCO INCIDENT AUTHORIZATION` ceremony banner, 3 stacked top banners colliding over Maya's portrait, and HandFan overlapping `NICOLE FRONT` in Bay 3).
4. [`db5ff22a-fe48-4b45-9796-102ecf1329a3/final_step_337.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/db5ff22a-fe48-4b45-9796-102ecf1329a3/final_step_337.png) — Post-victory Main Menu (`1440×900`, showing `"SINGLE-PLAYER CCG"`, `"Resume Battlefield Shift"` heading even when no match is active, `"Shift Turn 9 · TECHNOLOGIST"`, and `"Player 1 Health: 25/30 | Player 2 Health: 0/30"`).
5. [`cefeea77-2734-4f27-8b8d-7ed80f137c2b/final_step_506.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/cefeea77-2734-4f27-8b8d-7ed80f137c2b/final_step_506.png) — Deck Builder screen (`1440×900`, showing `ALL DEPTS | Student | Tech | Anti Workstudy | CHAOS | 1/1` filter pills in the left pane while the right roster list displays raw `TECH`, `FACILITIES`, `ADMIN`, `BOOKING` badges on the exact same cards).
6. [`e5c51bff-28da-4039-b639-ee8cd9db5a2c/final_step_63.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/e5c51bff-28da-4039-b639-ee8cd9db5a2c/final_step_63.png) — Post-defeat Main Menu (`1440×900`, showing `"Resume Battlefield Shift"` heading with `"Player 1 Health: 0/30"`).
7. [`0e61372d-f528-4c50-9a26-0813ffbd3479/final_step_34.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/0e61372d-f528-4c50-9a26-0813ffbd3479/final_step_34.png) — 3D Arena view (`1440×900`, showing 3D floating Active Policy badges and top-bar `[LIVE MATCH] Match: bw-match-5067` telemetry).
8. [`f1b0c31e-61f9-4517-a381-7cf7400476ff/final_step_197.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/f1b0c31e-61f9-4517-a381-7cf7400476ff/final_step_197.png) & [`final_step_248.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/f1b0c31e-61f9-4517-a381-7cf7400476ff/final_step_248.png) — Main Menu during an active match (`MATCH IN PROGRESS`).
9. [`d5792022-be44-4219-b7f4-413c67cf1886/final_step_137.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/d5792022-be44-4219-b7f4-413c67cf1886/final_step_137.png) — 3D Arena with the bottom `"SIMULATION / TEST UTILITY"` drawer open.
   *(Note: `6a5bfeef.../final_step_6.png` mentioned as an example in the prompt does not exist in `browser_evidence/`; 9 existing live screenshots across 7 browser evidence folders were inspected directly.)*

---

## 3. METHODS USED

1. **Static Component & State Flow Tracing:** Traced every user interaction path from initial app mount in `src/App.tsx` and `liveGameController` initialization in `src/ui/archive/matchBridge.ts` through `MainMenuScreen`, `BattlefieldScreen`, `DeckBuilderScreen`, `CardCollectionScreen`, `CardArchiveScreen`, `SettingsScreen`, and `CommandCenterScreen`.
2. **Terminology & Prop Cross-Referencing:** Audited all display-name helpers (`getDepartmentDisplayName`, `getCardTypeDisplayName`), CSS classes (`src/index.css`), and state-to-view mappers (`convertEngineToVisualState` vs `CARD_LIBRARY`) to detect discrepancies between how the same card, stat, or rule is labeled in different components.
3. **Settings & Control Wiring Audit:** Inspected every consumer of `settingsService` across `src/` to verify which settings toggles in `SettingsScreen.tsx` actually affect runtime behavior versus which are completely unwired UI placeholders.
4. **Visual Screenshot Correlation:** Cross-checked source-code layout and typography findings against 9 captured PNG screenshots from live Chromium sessions (`1440×900` and `900×700`) to confirm actual visual presentation, truncation, overlap, and readability.

---

## 4. FINDINGS SUPPORTED BY SPECIFIC EVIDENCE

### 4.1 Main Menu, Starting a New Match & Deck Selection

1. **Pre-Loaded Turn 4 Mock Demo State Shown on Initial Launch (`src/ui/archive/matchBridge.ts:959, 1772-1779`, `src/ui/mock_controller.ts:441-602`, `src/ui/screens/MainMenuScreen.tsx:218, 226, 293-298`):**
   - When a first-time player opens the game, `liveGameController` initializes its `visualState` from `defaultMockController.getState()`, which is a hardcoded Turn 4 mid-match demo (`matchId: 'bw-match-772'`, `turnNumber: 4`, `player.morale: 24`, `opponent.morale: 19`).
   - Consequently, before the player has ever played a single match, the Main Menu primary portal card displays:
     - Top-right status: **`Shift Turn 4 · TECHNOLOGIST`** (`MainMenuScreen.tsx:218`).
     - Card heading: **`Resume Battlefield Shift`** (`MainMenuScreen.tsx:226` — hardcoded string regardless of whether `isMatchActive` is true or false!).
     - Bottom status bar: **`Player 1 Health: 24/30`** and **`Player 2 Health: 19/30`** (`MainMenuScreen.tsx:293-298`).
   - Even after a match ends in Victory (`25/30` vs `0/30` in [`db5ff22a.../final_step_337.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/db5ff22a-fe48-4b45-9796-102ecf1329a3/final_step_337.png)) or Defeat (`0/30` vs `30/30` in [`e5c51bff.../final_step_63.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/e5c51bff-28da-4039-b639-ee8cd9db5a2c/final_step_63.png)), the heading still says **`Resume Battlefield Shift`** above the dead `0/30` health readout.
2. **Unprotected "Battlefield" Tab Drops New Players Into the Unexplained Turn 4 Mock Demo (`src/ui/components/TopNavigation.tsx:36`, `src/App.tsx:94-119`):**
   - `Battlefield` is the **first tab** on the universal `TopNavigation` bar (`TopNavigation.tsx:36`).
   - If a first-time player clicks `Battlefield` in the top navigation bar instead of clicking `Start a New Game` on the Main Menu, `App.tsx:103-119` renders `BattlefieldScreen` backed by `defaultMockController` (where `engineState === null`).
   - In this mock demo mode, `liveGameController.queueCard()` is hardcoded to return `false` (`matchBridge.ts:1628-1630`), causing the `RESERVE` button on the Booking Queue to fail with `"Could not reserve <card>: Check Shift balance or queue capacity (max 3)"` (`BattlefieldScreen.tsx:1197`) even when the player has 6 Shift and only 2 friendly tickets!
3. **Three Competing Launch Buttons on Main Menu (`src/ui/screens/MainMenuScreen.tsx:236-286`):**
   - The primary card presents three buttons side-by-side:
     1. `Start a New Game (Deploy Active Roster to Battlefield)` — opens the configuration modal (`isLaunchModalOpen`).
     2. `Start Match with Active Roster` (or `Resume Battlefield Shift` when a live match is active) — bypasses the modal and immediately starts a match with default parameters (`TECHNOLOGIST`, `RANDOM`).
     3. `Load Demonstration Battlefield (Demo Mode)` — loads the Turn 4 mock demo state.
   - Having both `"Start a New Game (Deploy Active Roster to Battlefield)"` and `"Start Match with Active Roster"` with nearly identical wording confuses first-time players about which button they should press.
4. **Hardcoded Player Hero Persona Regardless of Deck Supervisor (`src/ui/archive/matchBridge.ts:541-555`, `src/ui/components/HeroPortrait.tsx:107-119`):**
   - Even if a player builds a deck led by `Maya, Equipment Warden` (or an imported Supervisor card) and selects it in the New Game Launch Modal, `convertEngineToVisualState` (`matchBridge.ts:541-547`) and `HeroPortrait.tsx:107-119` hardcode Player 1 as **`Dave (Lead Technician) / Patch Bay Maestro`** (`/assets/cards/art/dave_maestro.jpg`) and Player 2 as **`Maya (Equipment Warden) / Compliance Auditor`** (`/assets/cards/art/maya_warden.jpg`).

---

### 4.2 Card Readability, Department Mapping & Visual States

1. **Corrupted / Misaligned Department Display Name Mapping (`src/ui/components/CardView.tsx:91-100`):**
   - `getDepartmentDisplayName(dept: Department)` in `CardView.tsx:91-100` maps internal engine departments to scrambled labels:
     ```ts
     case 'TECH': return 'Student';
     case 'ADMIN': return 'Tech';
     case 'FACILITIES': return 'Anti Workstudy';
     case 'BOOKING': return 'CHAOS';
     case 'CHAOS': return '1/1';
     ```
   - **Impact on First-Time Players (confirmed in [`5cc36d8e.../final_step_13.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/5cc36d8e-5958-4fd8-9218-605857499395/final_step_13.png) and [`cefeea77.../final_step_506.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/cefeea77-2734-4f27-8b8d-7ed80f137c2b/final_step_506.png)):**
     - `CHAOS` cards (`Projector Bulb Catastrophe`, `Dark Roast on the Soundcraft`, `Prof. Hendershot`) display **`1/1`** where their department name belongs! For a 0/0 spell like `Projector Bulb Catastrophe` or a 4/5 character like `Prof. Hendershot`, seeing **`1/1`** in the card header looks like a 1 Attack / 1 Health stat line bug.
     - `ADMIN` cards display **`Tech`**, while `TECH` cards display **`Student`**, and `BOOKING` cards display **`CHAOS`**.
     - Worse, `BoardMinionTile.tsx:233`, `DeckBuilderScreen.tsx:984` (the right-hand active deck list), and `BattlefieldScreen.tsx:1663` (`authorizedCardEffect` banner) render raw `card.department` (`TECH`, `ADMIN`, `FACILITIES`, `BOOKING`, `CHAOS`) instead of `getDepartmentDisplayName(card.department)`!
     - As visibly confirmed in [`cefeea77.../final_step_506.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/cefeea77-2734-4f27-8b8d-7ed80f137c2b/final_step_506.png), a player filtering by **`Student`** on the left pane of the Deck Builder sees `Dave, Patch Bay Maestro` labeled **`STUDENT`** on the card face, but **`TECH`** in the right-hand roster list! Filtering by **`Tech`** on the left pane shows `ADMIN` cards (`Emergency Equipment Override`), not `TECH` cards!
2. **Unexplained In-Joke Card Type Label `"Webco"` (`src/ui/components/CardView.tsx:102-110`, `392-396`):**
   - `getCardTypeDisplayName` maps `INCIDENT` to **`Webco`** on all card faces, collection filters, and deck builder tabs, while only `CardInspectorModal.tsx:104` passes `includeSpellHint = true` to show **`Webco (spell)`**, and the card footer (`CardView.tsx:395`) says **`DISRUPTIVE INCIDENT`**. A new player has no idea what `"Webco"` means without opening the inspector modal.
3. **`Prof. Hendershot` Permanently Dimmed and Locked `"ON BREAK"` in Collection and Deck Builder (`src/ui/mock_controller.ts:225`, `src/ui/components/CardView.tsx:215, 414-420`):**
   - Because `CARD_LIBRARY` in `mock_controller.ts:225` serves both as the Turn 4 demo battlefield data *and* as the official card catalog via `cardBridge.getBuiltInCards()`, `Prof. Hendershot (Guest Lecturer)` (`bw-c-011`) has `isExhausted: true` hardcoded on its library definition!
   - `CardView.tsx:215, 414-420` checks `card.isExhausted` on every card render (regardless of whether the card is on the battlefield or in the Collection/Deck Builder) and covers the entire card in a dark `bg-slate-950/80` overlay with a padlock badge reading **`ON BREAK`**.
   - As visually confirmed in [`5cc36d8e.../final_step_13.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/5cc36d8e-5958-4fd8-9218-605857499395/final_step_13.png) (row 2, col 3) and [`cefeea77.../final_step_506.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/cefeea77-2734-4f27-8b8d-7ed80f137c2b/final_step_506.png) (row 3, col 3), a first-time player browsing the Collection or Deck Builder sees `Prof. Hendershot` greyed out and locked with `"ON BREAK"`, making it look like a banned, unowned, or disabled card!
4. **Live Match Cards Flatten All Non-Supervisor Rarities to `'COMMON'` (`src/ui/archive/matchBridge.ts:453`):**
   - In `convertEngineToVisualState` (`matchBridge.ts:453`), every card in a live engine match has its rarity mapped as:
     ```ts
     rarity: isSupervisor ? 'SUPERVISOR' : 'COMMON',
     ```
   - Because `(def as any)?.rarity` is not preserved on non-Supervisor `CardDefinition` objects or falls back to `'COMMON'`, all `RARE` and `UNCOMMON` cards lose their blue/emerald rarity gems, borders, and holographic foil shimmers once a live match begins!
5. **Broken Image Alt-Text on 2D Board When Re-Rendering Across Cards (`src/ui/components/BoardMinionTile.tsx:71-73` vs [`ad57163f.../final_step_51.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/ad57163f-bafb-4ac4-a5b5-76f05f790751/final_step_51.png)):**
   - As seen in [`ad57163f.../final_step_51.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/ad57163f-bafb-4ac4-a5b5-76f05f790751/final_step_51.png) (Opponent Bay 3: `Prof. Hendershot (Guest)` raw browser broken-image alt text), 10 official cards lack on-disk `.jpg` files (`STAGE8_ARTWORK_RECOVERY_REPORT.md` confirms `BoardMinionTile.tsx` was subsequently patched in Gate 3 to fall back to `<CardArtFallback />`, though 10 of 22 official cards still show generic silhouette icons instead of unique character illustrations).
6. **Card Header & Footer Crowding on Compact Cards (`src/ui/components/CardView.tsx:250-268`, [`cefeea77.../final_step_506.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/cefeea77-2734-4f27-8b8d-7ed80f137c2b/final_step_506.png)):**
   - On `compact` cards in the HandFan and Deck Builder, the sub-header row (`pl-6 pr-1`) squeezes `ANTI WORKSTUDY` and `WORK STUDY` onto the same line, causing them to collide (`ANTI WORKSTUYWORK STUDY` on `Broadcast 4K Camera Rig` and `Freelance Studio Grip` in [`cefeea77.../final_step_506.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/cefeea77-2734-4f27-8b8d-7ed80f137c2b/final_step_506.png)), while long card names truncate heavily (`Broadcas...`, `Sub-Baseme...`, `Prof. Henders...`).

---

### 4.3 Understanding Attack, Health, Buffer, and Player Health

1. **Inconsistent Health Medallion Colors Between Cards in Hand and Minions on Board (`src/index.css:1236-1250, 1633-1678`, `src/ui/components/BoardMinionTile.tsx:257-273`, `src/ui/components/CardInspectorModal.tsx:130-143`):**
   - On **`CardView.tsx`** (cards in Hand, Collection, and Deck Builder), the bottom-left **Attack** medallion (`.ccg-stat-attack`, `src/index.css:1641`) is **Yellow/Amber** and the bottom-right **Health** medallion (`.ccg-stat-stamina`, `src/index.css:1669`) is **Ruby Red**.
   - On **`BoardMinionTile.tsx`** (the exact same character once deployed onto the 2D battlefield, lines 257–273), the bottom-left **Attack** medallion is **Yellow/Amber-to-Red** and the bottom-right **Health** medallion is **Emerald Green**!
   - And in **`CardInspectorModal.tsx`** (lines 130–143), **Attack** is **Red** (`text-red-400`) and **Health** is **Emerald Green** (`text-emerald-400`)!
   - Furthermore, there are no sword or shield icons inside the numerical medallions on either `CardView` or `BoardMinionTile` — only plain numbers inside colored circles whose colors swap between red and green depending on whether the card is in hand or on the board.
2. **Lack of Damaged vs Buffed Stat Visual Distinction on Board (`src/ui/components/BoardMinionTile.tsx:255-273`):**
   - Unlike standard CCGs where damaged health turns red and buffed stats turn green, `BoardMinionTile.tsx:272` renders `card.health ?? card.stamina` in static `text-white` inside an always-green circle, without showing `maxHealth` unless the user hovers the mouse over the 28px corner circle for the native browser `title` attribute.
3. **Confusing `"EST."` / `"EST. (MOCK DEMO)"` Sub-Label on Hero Damage Popups (`src/ui/components/HeroPortrait.tsx:76-79`):**
   - Whenever a Supervisor takes direct damage, `HeroPortrait.tsx:76-79` renders a floating damage popup with a second line reading **`EST.`** (in live matches) or **`EST. (MOCK DEMO)`** (in demo matches). That damage is *already resolved* authoritative damage (`-3 Player Health`), not an "estimate"! Labelling real damage `"EST."` makes players think it is only a hover preview.

---

### 4.4 Understanding Shift and Shift Length

1. **Dual Terminology (`"Shift"` vs `"Shift Length"` vs `"Shift Points"` vs `"SH"`):**
   - Cards and the Deck Builder curve call card cost **`Shift Length`** (`CardInspectorModal.tsx:126`, `DeckBuilderScreen.tsx:890`), the resource tray says **`SHIFT`** (`ShiftCrystals.tsx:64`), `QueueConveyor.tsx:83` abbreviates it **`SH`** (`RESERVE (1 SH)`), and error toasts call it **`Shift points`** (`BattlefieldScreen.tsx:1151`).
2. **Unexplained 5-Phase Turn Cycle vs `"END TURN"` Button (`src/ui/components/EndTurnButton.tsx:55-62`, `src/ui/screens/BattlefieldScreen.tsx:1264-1288`):**
   - In a live engine match, turns begin in Phase 1 (`SHIFT_START`) or advance directly to Phase 4 (`OPERATIONAL_ACTION`).
   - When the active phase is `SHIFT_START`, the Time Clock button reads **`START SHIFT / SHIFT START`** (`EndTurnButton.tsx:56, 61`). If a first-time player tries to drag a card from their hand before clicking `START SHIFT`, they receive a toast: `"Card deployments are only permitted during the Operational Action phase"` (`BattlefieldScreen.tsx:1073`).
   - Nothing on the screen prompts a new player at the start of Turn 1 that they must click the right-hand Time Clock button (`START SHIFT`) before they can play cards, nor is the 5-phase sequence visible anywhere on the battlefield HUD except as a 2.5-second transient banner (`phaseBannerText`).

---

### 4.5 Understanding the Booking Queue & `RESERVE`

1. **Zero In-Game Explanation of *Why* a Player Would Use the Booking Queue (`src/ui/components/QueueConveyor.tsx:75-85`, `src/ui/screens/BattlefieldScreen.tsx:1171-1199, 1262`):**
   - The Booking Queue is the signature mechanic of *Booking Wars*: reserving a card in the queue delays its arrival by 1 turn in exchange for a **-1 Shift discount** (`selectedCardQueueCost = Math.max(0, selectedHandCard.shiftCost - 1)` at `BattlefieldScreen.tsx:1262`).
   - However, the `RESERVE (<cost> SH)` button on `QueueConveyor.tsx:75-85` **is completely hidden** until the player clicks a card in their hand!
   - Even when `RESERVE (2 SH)` appears, its tooltip (`QueueConveyor.tsx:81`) only says `"Reserve <card> in Booking Queue (1 turn)"`. It never explains:
     - That reserving grants a **1 Shift discount** (`Cost - 1`, minimum 1 Shift in engine for most cards — note `BattlefieldScreen.tsx:1262` computes `Math.max(0, shiftCost - 1)` showing `RESERVE (0 SH)` on 1-cost cards!).
     - That the card will **automatically deploy for free at the start of your next shift**.
     - That each player can hold at most **3 active reservations**.
2. **`RESERVE (0 SH)` UI Display vs Engine Queue Floor Mismatch (`src/ui/screens/BattlefieldScreen.tsx:1262` vs `src/ui/screens/CommandCenterScreen.tsx:908-910`):**
   - `BattlefieldScreen.tsx:1262` calculates `selectedCardQueueCost` as `Math.max(0, selectedHandCard.shiftCost - 1)`. When a player selects a 1-Shift card (e.g., `First-Year Audit Intern`), the button displays **`RESERVE (0 SH)`** (verified in [`STAGE8_RESPONSIVE_VERIFICATION.md:29`](file:///Users/stevensm/antigravity/Booking-Wars/STAGE8_RESPONSIVE_VERIFICATION.md#L29)), whereas the rules specification (`CommandCenterScreen.tsx:580, 908`) states minimum queue cost is clamped to `>= 1 Shift`.

---

### 4.6 Understanding Deployment and Combat (`ZZZ`, Guard, Direct Strike, Pending Targets)

1. **Two Different Terms for Resting / Summoning Sickness (`"ON BREAK"` vs `"ZZZ"` vs `"resting"`):**
   - `CardView.tsx:418` labels `isExhausted` as **`ON BREAK`** with a Lock icon.
   - `BoardMinionTile.tsx:200` labels `isExhausted` as **`ZZZ`** with a Moon icon.
   - Clicking an exhausted minion on the board triggers a toast saying `"<Name> is resting and cannot attack"` (`BattlefieldScreen.tsx:1350, 1808`), without explaining whether the character is resting because it was just deployed this turn (summoning sickness) or because it already attacked this turn.
2. **Undiscoverable Dual Combat Input (Drag-to-Aim vs Click-Select-Then-Click-Target) (`src/ui/screens/BattlefieldScreen.tsx:807-828, 1802-1815`):**
   - In 2D mode, `BoardMinionTile` attaches `onPointerDownAttack` (`handleStartAttackAim`) on `pointerdown` (`BoardMinionTile.tsx:112`).
   - As soon as a player clicks down on a ready friendly minion, `handleStartAttackAim` immediately sets `isAimingAttack = true` and draws the SVG `TargetingArrow`. If the player releases the mouse button (`pointerup`) over the minion itself (intending a simple click-to-select), `handlePointerUp` (`BattlefieldScreen.tsx:772-787`) sees that the pointer was not released over `[data-opponent-slot]` or `[data-opponent-hero]` and **immediately clears `selectedAttackerSlot` to `null`** (`BattlefieldScreen.tsx:785`)!
   - Thus, in 2D mode, clicking a friendly minion and then clicking an enemy target fails unless the player drags the pointer from the friendly minion to the enemy target (or unless `onClick` fires after `pointerup`, which then selects the minion without the targeting arrow!).
3. **Mandatory `pendingDecision` Lockout Has No Cancel Button (`src/ui/screens/BattlefieldScreen.tsx:2026-2069`, `src/ui/archive/matchBridge.ts:779`):**
   - Once a card with a targeted ability is played or authorized, `state.pendingDecision` locks all other actions and disables `END TURN` (`TARGET REQUIRED`). While `BattlefieldScreen.tsx:1202-1252` pre-dims cards with 0 legal targets (`unplayableHandCardIds`), if a player has 2 friendly characters and plays a targeted card, they cannot cancel or undo the play during target selection (`canCancel: false`).

---

### 4.7 Understanding Incidents (`Webco`), Policies, and Equipment

1. **Inconsistent "Work Study" vs "Character" Targeting Rules (`src/ui/screens/BattlefieldScreen.tsx:1088, 2479`):**
   - When an Equipment card is selected in hand, the floating amber banner (`BattlefieldScreen.tsx:2479`) says:
     `CLICK A FRIENDLY WORK STUDY ON THE BATTLEFIELD TO EQUIP <NAME>`
   - However, in the game, `Work Study` is *both* the display name for all `CHARACTER` cards (`getCardTypeDisplayName('CHARACTER') === 'Work Study'` at `CardView.tsx:104`) *and* a specific character subtype distinct from `SUPERVISOR` (`Dave`, `Maya`) and `FACULTY` (`Prof. Hendershot`)!
   - A first-time player cannot tell whether Equipment or `Double-Booked Studio 4B` (*"Return an opposing Work Study to its owner's hand"*) can target `Dave, Patch Bay Maestro` or `Prof. Hendershot` because `CardView.tsx:265` labels **all** `CHARACTER` cards (including `Dave`, `Maya`, and `Prof. Hendershot`) as **`WORK STUDY`**!
2. **Hidden Max-2-Equipment Rule & Invisible Equipment Stat Bonuses on Board (`src/ui/screens/BattlefieldScreen.tsx:1091-1094`, `src/ui/components/BoardMinionTile.tsx:205-217`):**
   - A character can hold at most 2 equipment attachments (`BattlefieldScreen.tsx:1092`), but this rule is never mentioned on Equipment cards or in `CardInspectorModal`.
   - On the 2D board (`BoardMinionTile.tsx:205-217`), attached equipment is shown only as a tiny **`⚡ x1`** or **`⚡ x2`** badge in the top-right corner of the minion portrait; the player must hover the minion to see which gear is attached.
3. **Policy Replacement Rule Not Explained on Policy Cards (`src/ui/components/CardInspectorModal.tsx:167`):**
   - Each player only has **1 Active Policy slot** (`state.player.activePolicy`), so authorizing a new Policy replaces any existing Active Policy, and some cards like `Emergency Equipment Override` are categorized as `POLICY` (`mock_controller.ts:136`) even though their effect (*"Immediately resolve the front ticket in your Booking Queue"*) acts like a one-shot instant effect rather than a continuous passive rule.

---

### 4.8 Understanding AI Actions & Victory / Defeat

1. **No Visible Action Banner or Card Reveal When the AI Plays Incidents, Policies, or Equipment (`src/ui/screens/BattlefieldScreen.tsx:270-408`):**
   - Look at the AI turn dispatcher in `BattlefieldScreen.tsx:316-408`:
     - When the AI executes `ATTACK` (`lines 410-503`), the UI animates the lunge, board shudder, and floating damage medallions.
     - When the AI executes `PLAY_CARD` (Character deployment, `lines 316-336`), the character appears in the slot with a 700ms summoning ring.
     - **However**, when the AI executes `PLAY_INCIDENT` (`lines 377-388`), `PLAY_POLICY` (`lines 362-375`), `PLAY_EQUIPMENT` (`lines 339-360`), `QUEUE_CARD` (`lines 390-408`), or `RESOLVE_DECISION` (`lines 281-314`), **`BattlefieldScreen.tsx` does NOT trigger `setAuthorizedCardEffect`, does NOT show a toast, and does NOT display any floating damage popup!**
   - With a 750ms timer between AI steps (`BattlefieldScreen.tsx:229`), if the AI casts `Projector Bulb Catastrophe` (2 damage to all units) or `Dark Roast on the Soundcraft` (silencing and exhausting a friendly unit) or `DOODLE FRONT` (4 damage), the player's units suddenly lose health, die, or become silenced with **zero visual announcement of what card the AI just played**!
2. **Dead `showCombatLog` State — Combat Log UI Was Never Rendered (`src/ui/screens/BattlefieldScreen.tsx:579`, `src/ui/archive/matchBridge.ts:581-595`):**
   - `BattlefieldScreen.tsx:579` declares `const [showCombatLog, setShowCombatLog] = useState(false);`, and `matchBridge.ts:581-595` populates `state.recentCombatLog` from `engineState.historyLog`.
   - However, `showCombatLog` and `state.recentCombatLog` are **never referenced anywhere in the JSX of `BattlefieldScreen.tsx`**! There is no combat log button or action history drawer in the game, leaving players with no way to review what the AI just did on its turn.

---

### 4.9 Confusing Controls, Prototype/Beta Elements & Unwired Settings

1. **Completely Unwired Settings Toggles in `SettingsScreen.tsx` (`src/ui/screens/SettingsScreen.tsx:86-199`, `src/ui/settingsService.ts:9-25`):**
   - A grep of all references to `clientSettings` / `settingsService` across the entire repository confirms that `BattlefieldScreen.tsx:132, 1385` only ever reads **`clientSettings.screenShake`**!
   - The other **5 out of 6 settings controls** on `SettingsScreen.tsx` save to `localStorage` and show `"Preferences saved to client storage!"`, but **have zero implementation anywhere in the codebase**:
     1. **`Tactile Sound Effects` (`sfxEnabled`):** Unwired — no audio files or Web Audio API synthesis exist in the application.
     2. **`Sub-Basement Ambient Hum` (`ambientAudio`):** Unwired — no ambient audio exists in the application.
     3. **`Tactical Combat Resolution Speed` (`combatSpeed`: `normal` / `fast` / `instant`):** Unwired — `BattlefieldScreen.tsx` uses hardcoded `260ms`, `650ms`, `750ms`, and `850ms` `setTimeout` delays without reading `clientSettings.combatSpeed`.
     4. **`Card Holographic Foil Rendering` (`foilShimmer`: `subtle` / `vibrant` / `off`):** Unwired — `CardView.tsx:220` and `BoardMinionTile.tsx:164` unconditionally render `.card-holo-shimmer` for Supervisor and Rare cards without reading `clientSettings.foilShimmer`.
     5. **`Turn Handoff Privacy Curtain` (`handoffCurtain`):** Unwired in actual gameplay — only a mock wireframe demo inside `CommandCenterScreen.tsx:218` has a mock curtain state; `BattlefieldScreen.tsx` is single-player vs AI and never uses `handoffCurtain`.
2. **Exposed Prototype / Developer Chrome in Production Player Views:**
   - **`V1 Visual` Badge (`src/ui/components/TopNavigation.tsx:59-61`):** Displayed next to `BOOKING WARS` in the top navigation bar (and visible in [`cefeea77.../final_step_506.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/cefeea77-2734-4f27-8b8d-7ed80f137c2b/final_step_506.png)).
   - **`[DEMO MODE]` / `[LIVE MATCH] Match: bw-match-XXXX` Telemetry (`src/ui/components/TopNavigation.tsx:80-90`):** Exposes internal match IDs in the top header on wide screens.
   - **`Reset Demo` Button in Top Navigation (`src/ui/components/TopNavigation.tsx:122-132`, `src/App.tsx:64-66`):** Always visible whenever `activeScreen === 'BATTLEFIELD'`. If a player is in the middle of a real Turn 8 live match and clicks `Reset` / `Reset Demo` thinking it restarts their match, `liveGameController.reset()` (`matchBridge.ts:1750-1756`) **destroys their live `engineState` (`this.engineState = null`) and dumps them into the Turn 4 mock demo state**!
   - **`Sim Diagnostics` Button & Drawer (`src/ui/screens/BattlefieldScreen.tsx:2541-2601`):** A sliders button next to the player's `DECK` and `DISCARD` counters on the live battlefield opens a developer drawer labeled **`SIMULATION / TEST UTILITY — Dev tools to trigger queue movement and demo match reset`** with cheat buttons (`Expedite #BK-xxxx (-1 Turn)`), `Reset Match State`, and a raw JSON dump of both players' 30-card deck manifests and PRNG seeds (`match-deck-manifests-json`)!
   - **`Rules & Architecture` / `Rules & Specs` Screen (`src/ui/screens/CommandCenterScreen.tsx:1-1452`, `TopNavigation.tsx:42`, `MainMenuScreen.tsx:368-388`):** Exposed as a primary navigation tab (`Rules`) and Main Menu portal card (`Rules & Specs — Phase 1B math balance calculators, engine state specs, and test verifications`). Clicking it takes the player out of the game's sandstone theme into a developer dashboard (`Studio Architecture & Foundation Command Center · v1.1.0-LOCKED (Phase 1B Audit)`) featuring Firestore/OCR roadmap notes, 9,000-match Monte Carlo simulation tables, and 6 hardcoded `SAMPLE_CARDS` (`CommandCenterScreen.tsx:44-153`) with obsolete rarity names (`DEPARTMENT_CHAIR`, `STUDENT_WORKER`, `SHIFT_LEAD`, `DEANS_LIST`) and removed `Influence` stats that contradict the actual game!
   - **Settings Footer (`src/ui/screens/SettingsScreen.tsx:223-224`):** Displays `Version 1.0.0-V1-VISUAL · Engine: Phase 2C-A Approved Specification · Isolated Mock UI Client`.

---

## 5. CONFIRMED ISSUES

Every issue below is directly verified in the current source code and/or live browser screenshots:

| ID | Category | Confirmed Issue Summary | Authoritative Evidence (File : Lines / Screenshot) |
| :--- | :--- | :--- | :--- |
| **UX-C01** | Card Terminology | `getDepartmentDisplayName` maps `CHAOS -> "1/1"`, `TECH -> "Student"`, `ADMIN -> "Tech"`, `FACILITIES -> "Anti Workstudy"`, and `BOOKING -> "CHAOS"`, while `BoardMinionTile` and the Deck Builder right-hand roster list render raw `card.department` (`TECH`, `ADMIN`, etc.), creating severe filter/label contradictions. | [`CardView.tsx:91-100`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardView.tsx#L91-L100), [`BoardMinionTile.tsx:233`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/BoardMinionTile.tsx#L233), [`DeckBuilderScreen.tsx:984`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/DeckBuilderScreen.tsx#L984), [`final_step_13.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/5cc36d8e-5958-4fd8-9218-605857499395/final_step_13.png), [`final_step_506.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/cefeea77-2734-4f27-8b8d-7ed80f137c2b/final_step_506.png) |
| **UX-C02** | Collection / Deck Builder | `Prof. Hendershot (Guest Lecturer)` (`bw-c-011`) has `isExhausted: true` hardcoded in `CARD_LIBRARY`, causing `CardView` to render a dark `"ON BREAK"` lock overlay over the card inside the Card Collection and Deck Builder catalogs. | [`mock_controller.ts:225`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L225), [`CardView.tsx:215,414-420`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardView.tsx#L414-L420), [`final_step_13.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/5cc36d8e-5958-4fd8-9218-605857499395/final_step_13.png) |
| **UX-C03** | Unwired Settings | 5 of the 6 settings in `SettingsScreen.tsx` (`sfxEnabled`, `ambientAudio`, `combatSpeed`, `foilShimmer`, `handoffCurtain`) are completely unwired in gameplay code; only `screenShake` is read by `BattlefieldScreen.tsx`. | [`SettingsScreen.tsx:86-199`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/SettingsScreen.tsx#L86-L199), [`BattlefieldScreen.tsx:132,1385`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L1385) |
| **UX-C04** | AI Turn Readability | When the AI opponent casts an Incident (`PLAY_INCIDENT`), enacts a Policy (`PLAY_POLICY`), equips gear (`PLAY_EQUIPMENT`), or queues a card (`QUEUE_CARD`), `BattlefieldScreen.tsx` displays no ceremony banner, no toast, and no floating damage popups, and `showCombatLog` (`line 579`) is dead unrendered state. | [`BattlefieldScreen.tsx:281-408,579`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L339-L408) |
| **UX-C05** | Main Menu / Demo Bleed | Main Menu initializes with Turn 4 mock demo stats (`Shift Turn 4`, `24/30` vs `19/30`), hardcodes the `"Resume Battlefield Shift"` heading even when no match is active or after a match ends at `0/30`, and clicking the top-nav `Battlefield` or `Reset Demo` button drops the player into the non-engine mock demo state (where `RESERVE` fails). | [`MainMenuScreen.tsx:218,226,293-298`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/MainMenuScreen.tsx#L218-L298), [`TopNavigation.tsx:36,122-132`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/TopNavigation.tsx#L122-L132), [`matchBridge.ts:959,1628-1630,1750-1756`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/matchBridge.ts#L1750-L1756), [`final_step_337.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/db5ff22a-fe48-4b45-9796-102ecf1329a3/final_step_337.png) |
| **UX-C06** | Stat Color & Subtype Ambiguity | Health medallions are Ruby Red on `CardView` in hand (`src/index.css:1669`) but Emerald Green on `BoardMinionTile` on the battlefield (`BoardMinionTile.tsx:268`); and `CardView.tsx:104` labels all `CHARACTER` cards (including Supervisors and Faculty) as `Work Study`, contradicting cards that specifically target only the `WORK_STUDY` subtype. | [`src/index.css:1661-1678`](file:///Users/stevensm/antigravity/Booking-Wars/src/index.css#L1661-L1678), [`BoardMinionTile.tsx:265-273`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/BoardMinionTile.tsx#L265-L273), [`CardView.tsx:104,265`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardView.tsx#L104) |
| **UX-C07** | Live Match Rarity Loss | `convertEngineToVisualState` in `matchBridge.ts:453` maps `rarity: isSupervisor ? 'SUPERVISOR' : 'COMMON'`, stripping `RARE` and `UNCOMMON` visual treatments from all cards during live matches. | [`matchBridge.ts:453`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/matchBridge.ts#L453) |
| **UX-C08** | Prototype / Dev Artifacts in UI | Player UI exposes `V1 Visual`, `[DEMO MODE]`, `Reset Demo`, `EST. (MOCK DEMO)` / `EST.` on resolved hero damage popups, the bottom-right `Sim Diagnostics` cheat/manifest drawer, `Isolated Mock UI Client` footer in Settings, and the `CommandCenterScreen` (`Rules & Architecture`) developer audit dashboard with obsolete `SAMPLE_CARDS`. | [`TopNavigation.tsx:60,81,130`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/TopNavigation.tsx#L60), [`HeroPortrait.tsx:78`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/HeroPortrait.tsx#L78), [`BattlefieldScreen.tsx:2541-2601`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L2541-L2601), [`SettingsScreen.tsx:223-224`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/SettingsScreen.tsx#L223-L224), [`CommandCenterScreen.tsx:44-153`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/CommandCenterScreen.tsx#L44-L153) |
| **UX-C09** | Missing Onboarding / Queue Discount Hint | The Booking Queue `RESERVE (<cost> SH)` button is hidden until a hand card is selected, never explains the -1 Shift discount or 3-ticket limit, and displays `RESERVE (0 SH)` on 1-cost cards (`Math.max(0, shiftCost - 1)`). | [`QueueConveyor.tsx:75-85`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/QueueConveyor.tsx#L75-L85), [`BattlefieldScreen.tsx:1254-1263`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L1254-L1263) |
| **UX-C10** | Compact Viewport Banner & Hand Overlaps | On viewports with height `<= 800px` (e.g., `900×700`, `1024×768`, `1280×720`), resting HandFan cards overlap the bottom of Player Bays 2–4, and 3 top fixed banners (`top-14` toast, `top-20` AI turn banner, `top-24` phase transition banner) stack directly over Opponent Supervisor `Maya`'s portrait. | [`BattlefieldScreen.tsx:2010-2029,2610-2619`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L2010-L2029), [`final_step_69.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/54560d89-e42c-4271-b41a-d7496839e250/final_step_69.png) |

---

## 6. SUSPECTED ISSUES

1. **2D Single-Click vs Pointer-Drag Attack Friction (`src/ui/screens/BattlefieldScreen.tsx:772-787, 807-828`):**
   - Because `handleStartAttackAim` binds to `onPointerDown` and the global `pointerup` listener clears `selectedAttackerSlot` when released over a non-enemy element, players who attempt a two-click attack workflow in 2D mode (click friendly unit, release, move mouse, click enemy unit) rely on the synthetic `onClick` firing *after* `window.onpointerup` to re-toggle `selectedAttackerSlot`. If the pointer moves slightly during the initial click without dragging all the way to an enemy target, `onClick` may not fire on the child tile or may feel inconsistent compared to drag-to-attack.
2. **Legacy Browser `localStorage` Starter Deck Migration Hazard (`STAGE8_RESPONSIVE_VERIFICATION.md:9`, `src/ui/archive/savedDeckService.ts`):**
   - While Gate 2 fixed `createDefaultStarterDeck()` for clean browser profiles (`30/30` cards), existing browser profiles that previously persisted the old 18-card `starter_deck_av_crew` into `localStorage` still encounter `"Roster Deployment Blocked: Deck must contain exactly 30 cards (found 18)"` when selecting `AV Shift Roster (Default)` unless they manually add 12 cards in the Deck Builder.
3. **10 Missing Official `.jpg` Art Assets Reducing Visual Recognition on the Battlefield (`STAGE8_ARTWORK_RECOVERY_REPORT.md:58-62`, [`ad57163f.../final_step_51.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/ad57163f-bafb-4ac4-a5b5-76f05f790751/final_step_51.png)):**
   - Because 10 of the 22 official cards currently rely on `<CardArtFallback />`, multiple distinct characters on the 2D board (`Sub-Basement Asset Drone`, `First-Year Audit Intern`, `Freelance Studio Grip`, `Senior Archivist Eleanor`) render with the exact same generic headphone-silhouette SVG on the board (`BoardMinionTile.tsx:181-188` does not overlay the card's unique `IconComp` over `CardArtFallback` the way `CardView.tsx:301` does!), making them visually indistinguishable at a glance except by reading their truncated 9px nameplates.

---

## 7. UNKNOWNS

1. **Intended Canonical Department Display Names:**
   - It is unknown whether the project owner intends to restore canonical Humber department names (`Tech`, `Admin`, `Facilities`, `Booking`, `Chaos`) across all screens or whether a specific custom mapping (`Student`, `Tech`, `Anti Workstudy`, `CHAOS`, etc.) was desired from physical card printings (excluding the clear `"1/1"` bug on `CHAOS`).
2. **Intended Audio & Handoff Curtain Scope for Single-Player Release:**
   - It is unknown whether sound effects (`sfxEnabled`), ambient hum (`ambientAudio`), and local hotseat pass-and-play (`handoffCurtain`) are planned for implementation in a future milestone or if their toggles should be removed from `SettingsScreen.tsx` for single-player release.
3. **Availability of the 10 Missing Official Artwork Source Files:**
   - As documented in `STAGE8_ARTWORK_RECOVERY_REPORT.md`, 10 official card `.jpg` files are not present on disk or in `/tmp/` backups; whether original artwork files exist externally or should be illustrated/commissioned remains an open project-owner decision.

---

## 8. PRIORITIZED LIST OF RECOMMENDATIONS FOR A FUTURE COMMERCIAL POLISH STAGE (P0 / P1 / P2 — DO NOT IMPLEMENT)

> **Note:** Per strict Stage 8 read-only rules, **none** of the recommendations below have been implemented. They are organized into a prioritized roadmap for a future commercial polish stage.

### P0 — Critical First-Time Player Blockers & High-Confusion UX Defects
1. **Unify & Repair Department Display Labels (`CardView.tsx:91-100`, `BoardMinionTile.tsx:233`, `DeckBuilderScreen.tsx:984`, `BattlefieldScreen.tsx:1663`):**
   - Replace the `"1/1"` and mismatched mappings in `getDepartmentDisplayName` with consistent, human-readable department names (or owner-approved labels) and use the same display helper in `BoardMinionTile`, `DeckBuilderScreen`'s right-hand roster list, and `BattlefieldScreen` authorization banners so filter pills and card badges always match 1:1.
2. **Remove `isExhausted: true` from `Prof. Hendershot` in `CARD_LIBRARY` & Restrict `"ON BREAK"` Overlay to Battlefield Views (`mock_controller.ts:225`, `CardView.tsx:414`):**
   - Set `isExhausted: false` (or omit it) in `CARD_LIBRARY` for `bw-c-011` (apply demo exhaustion only inside `createInitialDemoState()` at `mock_controller.ts:528`), so `Prof. Hendershot` never appears locked `"ON BREAK"` in the Card Collection or Deck Builder.
3. **Add AI Action Announcements & Combat/Action History Log (`BattlefieldScreen.tsx:316-408, 579`):**
   - Trigger `setAuthorizedCardEffect` (or an `"OPPONENT AUTHORIZED: <Card Name>"` ceremony banner) and floating damage popups whenever the AI plays an Incident, Policy, or Equipment card, and wire up a compact, toggleable Action History / Combat Log drawer using `state.recentCombatLog` so players can always see what the AI did on its turn.
4. **Eliminate Unintended Demo Mode Entry Points & Fix Main Menu State (`MainMenuScreen.tsx:212-300`, `TopNavigation.tsx:36, 122-132`, `App.tsx:29-71`):**
   - Do not show Turn 4 mock demo stats (`Shift Turn 4`, `24/30` vs `19/30`) or the heading `"Resume Battlefield Shift"` on the Main Menu when `isLiveMatchActive` is `false`; show `"Start Your Battlefield Shift"` instead.
   - Make clicking `Battlefield` in `TopNavigation` when no live match is active either launch/prompt for a real engine match or hide the `Battlefield` tab until a match is active.
   - Remove `Reset Demo` from `TopNavigation` during live matches (or replace it with a confirmed `"Restart / Concede Shift"` action that starts a fresh engine match rather than resetting to `engineState = null` mock demo mode).
5. **Hide or Wire Up Unimplemented Settings Toggles (`SettingsScreen.tsx:76-225`):**
   - Either wire `combatSpeed` (scaling combat/AI timeouts in `BattlefieldScreen.tsx`) and `foilShimmer` (toggling `.card-holo-shimmer` in `CardView.tsx` / `BoardMinionTile.tsx`) while hiding/tagging `sfxEnabled`, `ambientAudio`, and `handoffCurtain` until audio/hotseat modes are built, or remove unwired toggles so players are not presented with non-functional controls.

### P1 — Gameplay Clarity, Stat Consistency & Onboarding Improvements
6. **Standardize Attack & Health Medallion Colors and Add Subtype Clarity (`CardView.tsx`, `BoardMinionTile.tsx`, `src/index.css`):**
   - Use consistent medallion colors across `CardView`, `BoardMinionTile`, and `CardInspectorModal` (e.g., Amber/Gold for Attack, Ruby Red or Emerald Green consistently for Health, Cyan for Buffer), and color damaged health vs buffed stats distinctly on board minions.
   - Distinguish the card category (`Character`) from the mechanical subtype (`Work Study` vs `Supervisor` vs `Faculty`) on the card sub-header (`CardView.tsx:265`) so players immediately know which characters are legal targets for `Work Study`-only cards (`Double-Booked Studio 4B`, `ANIME LIGHT METER`, `Equipment`).
7. **Overlay Unique Card Icon on `<CardArtFallback />` in `BoardMinionTile.tsx` (`BoardMinionTile.tsx:180-189`):**
   - Render `<IconComp />` over `<CardArtFallback />` on `BoardMinionTile` (matching `CardView.tsx:301`) so the 10 official cards without `.jpg` files display their distinct icon (`Clipboard`, `Glasses`, `Archive`, `Cpu`, `Hammer`, `UserCheck`) on the 2D battlefield instead of identical generic silhouettes.
8. **Preserve Real Card Rarity in Live Engine Matches (`matchBridge.ts:453`):**
   - Map `rarity` in `convertEngineToVisualState` from `def.rarity` / `bridge.getBuiltInCard(cardDefId)?.rarity` rather than collapsing all non-Supervisors to `'COMMON'`.
9. **Add a Concise First-Turn / Booking Queue Tooltip & How-to-Play Overlay (`QueueConveyor.tsx`, `EndTurnButton.tsx`):**
   - Show an always-visible subtle prompt on `QueueConveyor` when empty (*"Select a hand card to RESERVE (-1 Shift discount, deploys next turn, max 3)"*), align `selectedCardQueueCost` with the engine's actual queue discount formula, and pulse `START SHIFT` on Turn 1 Phase 1 with a tooltip explaining the turn start step.
10. **Match Player 1 Hero Alcove Portrait to Active Deck Supervisor (`matchBridge.ts:541-555`, `HeroPortrait.tsx:107-119`):**
    - Dynamically populate `p1Meta` and `p2Meta` (name, title, department, portrait artwork) from the active Supervisor card in each player's 30-card roster.

### P2 — Commercial Polish & Developer Chrome Removal
11. **Gate Developer Chrome Behind `?debug=1` (`TopNavigation.tsx`, `BattlefieldScreen.tsx`, `HeroPortrait.tsx`, `SettingsScreen.tsx`):**
    - Hide the `V1 Visual` badge, `[DEMO MODE]` / `matchId` header telemetry, `Load Demonstration Battlefield (Demo Mode)` button, `EST. (MOCK DEMO)` / `EST.` damage popup sub-labels, `Isolated Mock UI Client` footer, and the bottom-right `Sim Diagnostics` (`showSimDrawer`) button unless `?debug=1` or developer mode is explicitly active.
12. **Replace `CommandCenterScreen` in Player Navigation with a Clean Player Rulebook (`TopNavigation.tsx:42`, `MainMenuScreen.tsx:368-388`):**
    - Replace the Phase 1B developer audit dashboard (`Rules & Architecture`) in player-facing navigation with a clean, visual 1-page **"How to Play / Field Manual"** covering the 5-Phase Turn Loop, Shift & Booking Queue discounts, Front Desk Guard, Equipment, Policies, and Option A Health Buffer.
13. **Consolidate Top Battlefield Notification Banners (`BattlefieldScreen.tsx:2010-2029, 2610-2619`):**
    - Queue or dock top notifications into a single non-overlapping status strip so `feedbackMessage`, `phaseBannerText`, and the AI turn indicator never stack on top of each other or occlude Opponent Supervisor `Maya`.

---

## 9. EXPLICIT CONFIRMATION THAT NO EXISTING PROJECT FILES WERE MODIFIED

I explicitly confirm that:
1. **Zero existing project files** (`src/`, `public/`, configuration files, tests, or existing `.md` reports) were modified, overwritten, or deleted during this investigation.
2. **Zero browser instances** were launched and **zero changes** were made to `IndexedDB` or `localStorage`.
3. **Zero Git or GitHub commands** were executed.
4. Only this single authorized deliverable file (`/Users/stevensm/antigravity/Booking-Wars/STAGE8_SUBAGENT_PLAYER_UX_AUDIT.md`) was created.
