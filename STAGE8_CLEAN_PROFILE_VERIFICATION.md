# BOOKING WARS — STAGE 8 GATE 2 CLEAN-PROFILE VERIFICATION (`STAGE8_CLEAN_PROFILE_VERIFICATION.md`)

**Project:** BOOKING WARS: The Battle for the Booking Centre  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Isolated Browser Origin:** `http://127.0.0.1:3098/` *(completely separate browser `localStorage` and `IndexedDB` origin — user's `http://localhost:3000/` data remained 100% untouched)*  
**Viewport:** `1440×900` (Chromium)  
**Verified At:** `2026-11-23T18:58:00Z`  
**Status:** **PASS**

---

## 1. DEFECT FIXED IN GATE 2

- **Root Cause:** `createDefaultStarterDeck()` in [`src/ui/archive/savedDeckService.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/savedDeckService.ts#L106-L135) initialized `starter_deck_av_crew` (`AV Shift Roster (Default)`) with only **18 cards**, causing immediate validation failure (`Deck must contain exactly 30 cards (found 18)`) whenever a new player on a clean browser profile clicked `Start Match with Active Roster` or `Start a New Game`.
- **Minimal Repair Applied:**
  - Expanded `createDefaultStarterDeck()` to an **exact 30-card official built-in deck** (`0` imported scans required) while preserving `id: 'starter_deck_av_crew'`, `name: 'AV Shift Roster (Default)'`, `SAVED_DECKS_SCHEMA_VERSION = 1`, corruption recovery, existing saved-deck preservation, and all 10 original starter entries:
    - **Supervisor (`1`):** `dave_maestro` ×1
    - **Preserved Non-Supervisors (`17`):** `sarah_cable` ×2, `broadcast_camera` ×2, `marcus_audio` ×2, `bulb_catastrophe` ×2, `gaffer_tape` ×2, `freelance_grip` ×2, `emergency_override` ×1, `asset_tag_drone` ×2, `c_stand_forest` ×2
    - **Added Official Built-In Non-Supervisors (`12`):** `audit_intern` ×2, `senior_archivist` ×2, `assistant_booking_coord` ×2, `admin_walkie_talkie` ×2, `shotgun_boom_rig` ×2, `lost_key_fob` ×1, `red_bull_stash` ×1
  - Updated [`src/ui/archive/tests/deckBuilder.test.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/tests/deckBuilder.test.ts#L309-L342) and [`src/ui/archive/tests/matchIntegration.test.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/tests/matchIntegration.test.ts#L264-L321) to test `<30` / `>30` rejection using explicit synthetic 18-card and 31-card invalid rosters instead of assuming the default starter deck is broken.
  - Added 4 clean-profile behavioral regression tests in [`src/ui/archive/tests/stage8_starter_deck_artwork.test.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/tests/stage8_starter_deck_artwork.test.ts).

---

## 2. AUTOMATED TEST VERIFICATION

- **Targeted Suite:** `node --import tsx --test src/ui/archive/tests/stage8_starter_deck_artwork.test.ts src/ui/archive/tests/deckBuilder.test.ts src/ui/archive/tests/matchIntegration.test.ts` -> **67 / 67 PASS** (`25` suites, `265.01ms`)
- **Full Repository Suite:** `node --import tsx --test "src/**/tests/**/*.test.ts"` -> **1,133 / 1,133 PASS** across **371 suites** (`0` failures, `2,104.19ms`)
- **TypeScript (`npx tsc --noEmit`):** **0 errors**

---

## 3. ISOLATED CLEAN-PROFILE LIVE BROWSER VERIFICATION (`http://127.0.0.1:3098/`)

- **Browser Agent:** `ad57163f-bafb-4ac4-a5b5-76f05f790751` (`Gemini 3.8 Flash`, `1440×900`, NO `page.evaluate`, NO Demo Mode)
- **Host-Verified Evidence:**
  - `visited_origins`: `http://127.0.0.1:3098`
  - `blocked_origins`: `none`
  - Screenshot (`step_51`): `/Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/ad57163f-bafb-4ac4-a5b5-76f05f790751/final_step_51.png`
- **Console / Uncaught Page Errors:** **`0`** across all 51 steps.

### Clean-Profile UI Checks
- **Card Collection:** `Total Cards: 22`, `Supervisors: 2`, `Rares: 4`, `Uncommons: 6`, `Imported: 0`
- **Card Archive:** `Historical Scans: 0`, `Playable Variations: 0`, `PSD Templates: 0`, `IndexedDB Footprint: 0 B` (`Your Physical Card Archive is Empty`)
- **Deck Builder:** Single default saved deck `AV Shift Roster (Default) (30 cards)` -> `30 / 30 Cards · Valid Roster`, `1` Supervisor (`Dave, Patch Bay Maestro`), `0` Imported cards.

### Fresh Main-Menu Match Verification (`bw-match-5322`)
- **Launch Path:** Main Menu -> `Start a New Game` -> `AV Shift Roster (Default)` / `Level 3: Technologist` / `Film Studio Soundstage` -> `Start New Game`.
- **Match Snapshot:** `matchId: "bw-match-5322"`, `capturedAt: "2026-11-23T18:53:05.325Z"`, `prngSeed: 3170041966`.
- **P1 Legality (`starter_deck_av_crew`):** `exact30Cards: true`, `exact1Supervisor: true`, `exact29NonSupervisors: true`, `max2CopiesPerTitle: true` (`2`), `min15UniqueNonSupervisors: true` (`16`), `importedCardCount: 0`, `officialCardCount: 30`, `allPassed: true`.
- **AI P2 Legality (`ai_deck_technologist_1795459985320_1966`):** `exact30Cards: true`, `exact1Supervisor: true` (`Maya, Equipment Warden`), `exact29NonSupervisors: true`, `max2CopiesPerTitle: true` (`2`), `min15UniqueNonSupervisors: true` (`17`), `importedCardCount: 0`, `officialCardCount: 30`, `allPassed: true`.
- **Gameplay Turns Played:** Played 4 complete turns into Turn 5 Start (`Dave 27 HP` vs `Maya 27 HP`, `6/6` Shift, `21` Deck vs `21` Deck, `5` Discard):
  - **Turn 1:** Deployed `First-Year Audit Intern` (Bay 3 VIP) & `Sub-Basement Asset Drone` (Bay 2); AI deployed `Freelance Studio Grip`.
  - **Turn 2:** Struck Maya (`30 -> 27 HP`), deployed `Marcus, Audio Wizard` (Bay 4) silencing `Freelance Studio Grip`; AI traded Grip into Audit Intern and deployed `Senior Archivist Eleanor` (`GUARD`).
  - **Turn 3:** Reserved `Broadcast 4K Camera Rig` (`1 turn`), damaged Eleanor (`5 -> 1 HP`); AI deployed `Prof. Hendershot` (`4/3`) and attacked Dave (`30 -> 25 HP`).
  - **Turn 4:** `Broadcast 4K Camera Rig` arrived from Queue onto Bay 1 (`2/6`); authorized `Projector Bulb Catastrophe` (`2` AoE dmg, clearing Grip & Eleanor); deployed `Assistant Booking Coordinator` (Bay 3 VIP, healing Dave `25 -> 27 HP`); AI deployed `Asset Drone` and traded Hendershot into Coordinator.
  - **Turn 5:** Started cleanly at `6/6` Shift with `Broadcast 4K Camera Rig (2/4)` ready on board (`0` errors).
