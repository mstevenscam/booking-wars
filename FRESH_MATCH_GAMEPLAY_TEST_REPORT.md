# BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
# FRESH MATCH GAMEPLAY TEST REPORT (`FRESH_MATCH_GAMEPLAY_TEST_REPORT.md`)

**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Audit Date:** 2026-11-20 (Updated for Stage 8 Gate 1 Closure — Incorporates Phase 1, Phase 2 Closure, Stage 7 Gates 2–6, Final Audit Browser Pass A, Phase 6 Surgical Repairs & Final Audit Browser Pass B)  
**Current Verified Baseline:** **1,129 / 1,129 tests PASS** across **370 suites** | `npx tsc --noEmit`: **0 errors** | `npm run build`: **PASS** (`473ms`)  
**Evidence Standard:** Strictly separates all 5 evidence tiers:
1. **Actual Live Browser Matches** (launched from Main Menu -> `Start a New Game` at `http://localhost:3000/`, Chromium `1440×900`, `0` console/page errors)
2. **Host-Verified Visual Evidence** (PNG artifacts captured during live browser matches)
3. **Engine-Backed Automated Simulations** (deterministic Node.js match simulations)
4. **Unit and Integration Tests** (behavioral regression test suites)
5. **Source-Code Inspection** (read-only specialist audits with exact file/line citations)

No demo matches or injected states were used for browser matches.

---

## 1. PRIORITY 1 AUDIT CORRECTION (PRIOR REPORT RETRACTED)

The initial pre-audit version of this report contained fabricated turn logs referencing non-existent cards (`Facilities Runner`, `Compliance Auditor`, `Dr. Jennifer Sterling`, `Heavy Duty Pelican Case`) and mischaracterized a Node.js engine test (`fresh_match_card_matrix.test.ts`) as a browser main-menu match. That report was replaced with verified empirical logs from **actual live browser matches** launched from the Main Menu across all 3 themed arenas in both **3D Arena** (Phase 1 & Phase 2 Closure) and **Polished 2D Board** (Stage 7 + Final Gameplay Acceptance Audit Pass A & Pass B, including full **Victory** and **Defeat** lifecycles), plus deterministic engine simulation and behavioral unit test results.

---

## 2. LIVE BROWSER COLLECTION & ARCHIVE INVENTORY (`http://localhost:3000/`, `1440×900`)

- **Total Playable Collection Cards:** **41** (**22 Official** built-in cards `bw-c-001` through `bw-c-022` + **19 Imported** physical archive cards in IndexedDB `BookingWarsArchiveDB`; **0** additional User-Created drafts; untouched and preserved).
- **Archive Telemetry Verified Live:** `Historical Scans: 64`, `PSD Templates: 0`, `Playable Variations: 19`, `IndexedDB Footprint: 62.7 MB`.
- **All 19 Imported Cards Confirmed Eligible in Deck Builder:**
  1. `TOBY FRONT` (`play-1794932777141-46f01`)
  2. `ROB AMBROSE AUDU FRONT` (`play-1794936160651-l42m8`)
  3. `STERN CARRARA FRONT` (`play-1794936230690-ifpu0`)
  4. `DOODLE FRONT` (`play-1794936285427-ydpie`)
  5. `DRE FRONT` (`play-1794936323138-bhvy5`)
  6. `DIANA` (`play-1794936333201-6c73d`)
  7. `GRIFF FRONT` (`play-1794936364100-rqhv3`)
  8. `DYLAN WRAY FRONT` (`play-1794947942127-163c3`)
  9. `ELIZA FRONT` (`play-1794947957202-xu7nh`)
  10. `JAMES FRONT` (`play-1794947964629-vllp9`)
  11. `NOLAN RYAN` (`play-1794948004988-xfteo`)
  12. `ALI FRONT` (`play-1794948136285-6zqov`)
  13. `CARRARA FRONT` (`play-1794948152723-5r8xm`)
  14. `JENNA DODMAN FRONT` (`play-1794948166020-ghdwq`)
  15. `LASERS FRONT` (`play-1794948176870-qp99q`)
  16. `UNDEAD SPENCER FRONT` (`play-1794948211131-49jl7`)
  17. `ANIME LIGHT METER` (`play-1795099793550-v6cen` — 4 Shift Uncommon Tech Incident, `Helping Hand: Give a Work Study card +2/+2`; inventoried in Stage 7 Gate 1 & verified live in Final Audit Pass A / Pass B)
  18. `BOOKING CENTER BABY FRONT` (`play-1795099823926-ldmhe`)
  19. `AUDIO DISTRUPTION TOBIAS` (`play-1795099940950-6mu8i`)
- **Pre-existing Saved Deck Preserved:** `AV Shift Roster (Default)` (30 cards in live user storage; note clean-profile `createDefaultStarterDeck()` 18-card defect in `savedDeckService.ts:106-126` is tracked for Stage 8 Gate 2).

---

## 3. FRESH LEGAL 30-CARD DECK MANIFESTS BUILT VIA DECK BUILDER UI (PHASES 1 & 2)

### Deck A — `Audit Fresh Deck 1` (30/30 Valid, 18 Imported + 12 Official)
- **Supervisor (1):** `Dave, Patch Bay Maestro` x1
- **Imported (18):** 18 imported cards (`TOBY FRONT`, `ROB AMBROSE AUDU FRONT`, `STERN CARRARA FRONT`, `DOODLE FRONT`, `DRE FRONT`, `DIANA`, `GRIFF FRONT`, `DYLAN WRAY FRONT`, `ELIZA FRONT`, `JAMES FRONT`, `NOLAN RYAN`, `ALI FRONT`, `CARRARA FRONT`, `JENNA DODMAN FRONT`, `LASERS FRONT`, `UNDEAD SPENCER FRONT`, `BOOKING CENTER BABY FRONT`, `AUDIO DISTRUPTION TOBIAS`) x1 each
- **Official Characters (3):** `Sarah, Cable Wrangler` x1, `First-Year Audit Intern` x1, `Freelance Studio Grip` x1
- **Official Equipment (2):** `Industrial Gaffer Tape` x1, `Admin Walkie-Talkie (Channel 3)` x1
- **Official Incidents (4):** `Dark Roast on the Soundcraft` x2, `Projector Bulb Catastrophe` x1, `Overdue Equipment Red Notice` x1
- **Official Policies (2):** `Forest of Century Stands` x1, `Emergency Equipment Override` x1

### Deck B — `Audit Fresh Deck 2` (30/30 Valid, 12 Imported + 18 Official)
- **Supervisor (1):** `Maya, Equipment Warden` x1
- **Imported (12):** `DIANA` x1, `ALI FRONT` x1, `BOOKING CENTER BABY FRONT` x1, `CARRARA FRONT` x1, `DYLAN WRAY FRONT` x1, `ROB AMBROSE AUDU FRONT` x1, `TOBY FRONT` x1, `DOODLE FRONT` x1, `ELIZA FRONT` x1, `JAMES FRONT` x1, `STERN CARRARA FRONT` x1, `GRIFF FRONT` x1
- **Official Characters (6):** `Sarah, Cable Wrangler` x2, `Marcus, Audio Wizard` x2, `Freelance Studio Grip` x1, `Assistant Booking Coordinator` x1
- **Official Equipment (4):** `Industrial Gaffer Tape` x2, `High-Gain Shotgun Boom Rig` x1, `Lost Master Key Fob` x1
- **Official Incidents (5):** `Dark Roast on the Soundcraft` x1, `Projector Bulb Catastrophe` x1, `Double-Booked Studio 4B` x1, `Overdue Equipment Red Notice` x1, `Emergency Coffee Stash (Red Bull Reserve)` x1
- **Official Policies (2):** `Forest of Century Stands` x1, `Emergency Equipment Override` x1

### Deck C — `Closure Lifecycle Deck 1` (30/30 Valid, 10 Imported + 20 Official)
- **Supervisor (1):** `Dave, Patch Bay Maestro` x1
- **Imported (10):** `ALI FRONT` x1, `CARRARA FRONT` x1, `TOBY FRONT` x1, `JAMES FRONT` x1, `ELIZA FRONT` x1, `DOODLE FRONT` x1, `DIANA` x1, `STERN CARRARA FRONT` x1, `NOLAN RYAN` x1, `GRIFF FRONT` x1
- **Official Characters (7):** `Sarah, Cable Wrangler` x2, `First-Year Audit Intern` x2, `Freelance Studio Grip` x1, `Marcus, Audio Wizard` x2
- **Official Equipment (3):** `High-Gain Shotgun Boom Rig` x2, `Lost Master Key Fob` x1
- **Official Incidents (5):** `Overdue Equipment Red Notice` x2, `Dark Roast on the Soundcraft` x1, `Projector Bulb Catastrophe` x1, `Emergency Coffee Stash (Red Bull Reserve)` x1
- **Official Policies (4):** `Forest of Century Stands` x2, `Emergency Equipment Override` x2

### Deck D — `Closure Lifecycle Deck 2` (30/30 Valid, 9 Imported + 21 Official)
- **Supervisor (1):** `Dave, Patch Bay Maestro` x1
- **Imported (9):** `UNDEAD SPENCER FRONT` x1, `DRE FRONT` x1, `LASERS FRONT` x1, `AUDIO DISTRUPTION TOBIAS` x1, `NOLAN RYAN` x1, `STERN CARRARA FRONT` x1, `GRIFF FRONT` x1, `DOODLE FRONT` x1, `BOOKING CENTER BABY FRONT` x1
- **Official Characters (4):** `Broadcast 4K Camera Rig` x2, `Prof. Hendershot (Guest Lecturer)` x2
- **Official Equipment (2):** `High-Gain Shotgun Boom Rig` x2
- **Official Incidents (10):** `Overdue Equipment Red Notice` x2, `Projector Bulb Catastrophe` x2, `Double-Booked Studio 4B` x2, `Dark Roast on the Soundcraft` x2, `Emergency Coffee Stash (Red Bull Reserve)` x2
- **Official Policies (4):** `Forest of Century Stands` x2, `Emergency Equipment Override` x2

*(See Section 5 below for the complete verbatim Human P1 & AI P2 30-card Deck Manifests captured via Dev Diagnostics in Final Audit Matches `bw-match-1476`, `bw-match-1066`, and `bw-match-7174`.)*

---

## 4. TIER 1 & TIER 2 EVIDENCE: PHASE 1 & PHASE 2 CLOSURE LIVE 3D BROWSER MATCHES

### Phase 1 Audit Matches (Matches #1, #2A, #2B, #3)

#### Match #1 (Pre-Repair Baseline) — `bw-match-9985`
- **Launch Path:** Main Menu -> `Start a New Game` -> `Audit Fresh Deck 1` / `Level 3: Technologist` / `Film Studio Soundstage` -> `Start New Game`.
- **Turns Played:** Turns 1–6 (live match, started at Turn 1, 30/30 Player Health).
- **Cards Exercised Live:** `First-Year Audit Intern`, `Industrial Gaffer Tape`, `Dark Roast on the Soundcraft`, `DIANA`, `Projector Bulb Catastrophe`, `NOLAN RYAN` (`Express Checkout` drew `CARRARA FRONT`), `DOODLE FRONT`, `CARRARA FRONT` (plus `UNDEAD SPENCER FRONT` drawn in hand on Turn 3). AI played `First-Year Audit Intern`, `Industrial Gaffer Tape`, `JAMES FRONT`, `Dave, Patch Bay Maestro`, `JENNA DODMAN FRONT`, `Assistant Booking Coordinator` (`Happy Vicky` healed Maya 28 -> 30 HP), and queued `High-Gain Shotgun Boom Rig` (`#BK-p2_1`).
- **Host-Verified Visual Evidence (Tier 2):** `<appDataDir>/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/d5792022-be44-4219-b7f4-413c67cf1886/final_step_137.png` (confirmed imported card scans rendered on 3D battlefield).
- **Defects Uncovered (All Subsequently Repaired in Priority 4):**
  1. 3D Arena lacked `START SHIFT` / `END TURN` and `AUTHORIZE` buttons.
  2. Clicking/dragging onto empty 3D bays failed to deploy Characters.
  3. Raised selected Incident card occluded center of `AUTHORIZE` button in 2D Board.
  4. Toggling `3D ARENA` -> `2D BOARD` fired spurious `"WebGL graphics context lost"` toast.
  5. Direct-strike preview badge displayed `(MOCK DEMO)` in a live match.

#### Match #2A (Post-Repair Round 1) — `bw-match-0242`
- **Launch Path:** Main Menu -> `Start a New Game` -> `Audit Fresh Deck 2` / `Level 2: Work Study` / `Media Equipment Rental Centre`.
- **Turns Played:** Turns 1–2 in 3D Arena.
- **Outcome:** Verified 3D `START SHIFT`/`END TURN`, 3D deployment (`CARRARA FRONT` to Bay 1), 3D combat, and unoccluded center-click of `AUTHORIZE Emergency Coffee Stash (Red Bull Reserve)`. **Caught a real sparse-slot bug:** `matchBridge.ts` mapped `pendingDecision.eligibleSlots` using sparse array index `0` instead of visual `slotId` (`slot_1` -> `1`), highlighting empty Bay 0 and soft-locking `red_bull_stash`. Fixed immediately in `matchBridge.ts` + regression Test 9.

#### Match #2B (Post-Repair Round 1) — `bw-match-3178`
- **Launch Path:** Main Menu -> `Start a New Game` -> `Audit Fresh Deck 2` / `Level 2: Work Study` / `Media Equipment Rental Centre`.
- **Turns Played:** Turns 1–7 exclusively in 3D Arena (until final 3D->2D toggle check on Turn 7).
- **Cards Exercised Live:** `Sarah, Cable Wrangler`, `ELIZA FRONT`, `JAMES FRONT`, `ALI FRONT`, `CARRARA FRONT`, `TOBY FRONT`, `High-Gain Shotgun Boom Rig` (attached to `TOBY FRONT` in 3D Arena), `Double-Booked Studio 4B` (authorized via unoccluded center-click in 3D Arena). AI played `CARRARA FRONT`, `First-Year Audit Intern`, `DIANA`, `Maya, Equipment Warden`, `STERN CARRARA FRONT`, `ROB AMBROSE AUDU FRONT`, `Senior Archivist Eleanor` (`bw-c-012`, defined at `src/ui/mock_controller.ts:230`; note `'Sloane'` does not exist in `src/`), and queued `DOODLE FRONT` (`#BK-p2_1`, counted down `3 -> 2 -> 1 -> 0`, dealt 4 damage to Player).
- **Verified PASS:** 3D Time Clock, 3D Character deployment, 3D Equipment attachment, unoccluded 3D `AUTHORIZE`, direct combat & direct-strike badge without `(MOCK DEMO)`, AI turns & Booking Queue, and clean `3D ARENA -> 2D BOARD` toggle with **0 spurious WebGL context-loss toasts**.
- **Host-Verified Visual Evidence (Tier 2):** `<appDataDir>/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/f1b0c31e-61f9-4517-a381-7cf7400476ff/final_step_197.png`.
- **Defect Caught & Fixed:** Equipment instruction banner (`pointer-events-auto`) overlapped friendly 3D bays; fixed with `pointer-events-none`. Also confirmed the same sparse-slot `slotId` mismatch affected out-of-order opponent bays on `double_booked_studio`.

#### Match #3 (Post-Sparse-Slot-Fix Re-Verification) — `bw-match-0562`
- **Launch Path:** Main Menu -> `Start a New Game` -> `Audit Fresh Deck 2` / `Level 2: Work Study` / `Christmas Fantasy Battlefield`.
- **Turns Played:** Turns 1–3 **100% in 3D Arena** (never toggled to 2D), then clean return to Main Menu.
- **Verified PASS:**
  1. **Sparse-Slot Friendly 3D `pendingDecision` (`red_bull_stash`):** Deployed `ALI FRONT` into Bay 1 (leaving Bay 0 empty), authorized `Emergency Coffee Stash`, verified highlight ring appeared on occupied Bay 1, clicked `ALI FRONT` directly in 3D Arena -> `Target selected: ALI FRONT`, `pendingDecision` cleared, Discard incremented `0 -> 1`.
  2. **Enemy-Targeting 3D `pendingDecision` (`Marcus, Audio Wizard`):** Deployed `Marcus` to Bay 2, verified highlight ring on opponent's `Marcus` in top Bay 0, clicked directly in 3D Arena -> `Target selected: Marcus, Audio Wizard`, `pendingDecision` cleared.
  3. **Equipment Instruction Banner Pass-Through (`Lost Master Key Fob`):** Clicked directly over the instruction banner onto `ALI FRONT` in Bay 1 -> equipped cleanly.
- **Host-Verified Visual Evidence (Tier 2):** `<appDataDir>/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/f1b0c31e-61f9-4517-a381-7cf7400476ff/final_step_248.png`.

---

### Phase 2 Closure Lifecycle Browser Runs (Runs A, B & Stage 4.4 — `http://localhost:3000/`, `1440×900`, `0` Console Errors)

#### Closure Lifecycle Run A (`Closure Lifecycle Deck 1` — Victory Lifecycle, `Overdue Equipment Red Notice`, Policies & Imported Cards)
- **Victory Match `bw-match-0097` (Level 1: First Year, Film Studio Soundstage, 3D Arena):**
  - Played Turns 1–9 strictly in 3D Arena.
  - Reduced Opponent (`Maya, Equipment Warden`) from `30 -> 0` Player Health on Turn 9.
  - **`SHIFT VICTORY`** modal rendered cleanly (`Final Player Health: 30 | Opponent: 0 | Turns Clocked: 9`).
  - Verified modal backdrop blocked clicks on the underlying 3D board and `END TURN` button.
  - Clicked `Return to Main Menu` -> exited cleanly to Main Menu.
  - **Host-Verified Visual Evidence (Tier 2):** `<appDataDir>/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/cefeea77-2734-4f27-8b8d-7ed80f137c2b/final_step_506.png` (and subagent victory screenshot `step_499_shot_1_victory_modal.png`).
- **`Overdue Equipment Red Notice` Live in 3D Arena (3 Matches in Run A: `bw-match-2734` T5, `bw-match-7853` T4, `bw-match-2877` T7):**
  - Authorized `Overdue Equipment Red Notice` in 3D Arena (`-2` Shift).
  - Verified amber target ring and `CLICK TO TARGET` prompt rendered on the opponent's active `QueueConveyor` ticket (`#BK-p2_1`).
  - Clicked `#BK-p2_1` directly on `QueueConveyor` -> verified `turnsRemaining` incremented `+1` (`3 -> 4` / `1 -> 2`), `pendingDecision` cleared cleanly, and `END TURN` re-enabled.
- **Policy Cards Authorized Live in Run A (`bw-match-8842`, `bw-match-4779`, `bw-match-2734`, `bw-match-7853`):**
  - Authorized `Forest of Century Stands` (`-2` Shift) and `Emergency Equipment Override` (`-3` Shift) cleanly in 3D Arena.
  - Confirmed pre-repair UI gap: 3D Arena lacked a persistent Active Policy HUD badge (repaired in Stage 3 `BattlefieldScreen.tsx:2116-2150` and live-verified in Stage 4.4 `bw-match-5067`).
- **Imported Cards Verified Live in Run A:**
  - `GRIFF FRONT` (Equipment, cost 4) attached to `Marcus, Audio Wizard` (`bw-match-4779` T9) and `ALI FRONT` (`bw-match-2734` T8) and blocked the first incoming damage instance cleanly.
  - `NOLAN RYAN` (`Express Checkout` draw), `DOODLE FRONT`, `ALI FRONT`, `CARRARA FRONT`, `TOBY FRONT`, `JAMES FRONT`, `ELIZA FRONT`, and `DIANA` all deployed/authorized and resolved in 3D Arena; AI also deployed imported cards including `JENNA DODMAN FRONT`, `LASERS FRONT`, and `TOBY FRONT`.

#### Closure Lifecycle Run B (`Closure Lifecycle Deck 2` — Defeat Lifecycle)
- **Defeat Match `bw-match-5780` (Level 6: Thesis Defence, Media Equipment Rental Centre, 3D Arena):**
  - Played Turns 1–5 strictly in 3D Arena (`Forest of Century Stands` cast on Turn 3, confirming `4 -> 2` Shift deduction and pre-repair missing 3D Policy HUD).
  - Player Health progressed `30 -> 30 -> 27 -> 21 -> 11 -> 0` under AI attacks.
  - **`SHIFT CITATION`** Defeat modal rendered cleanly (`Final Player Health: 0 | Opponent: 30 | Turns Clocked: 5`).
  - Verified post-game lockout: backdrop clicks over the 3D board `(200, 450)` and `END TURN` `(1280, 480)` produced zero post-game actions.
  - Clicked `Return to Main Menu` -> exited cleanly to Main Menu.
  - **Host-Verified Visual Evidence (Tier 2):** `<appDataDir>/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/e5c51bff-28da-4039-b639-ee8cd9db5a2c/final_step_63.png` (confirmed Main Menu resume preview showing `Player 1 Health: 0/30 | Player 2 Health: 30/30` at Turn 5).

#### Stage 4.4 Post-Repair Live 3D Active Policy HUD Verification — `bw-match-5067`
- **Launch Path:** Main Menu -> `Start a New Game` -> `Closure Lifecycle Deck 1` / `Level 1: First Year` / `Christmas Fantasy Battlefield` (3D Arena, `1440×900`).
- **Policy Authorized:** `Emergency Equipment Override` (Cost 3, Turn 3).
- **Verified PASS:**
  - `[data-testid="policy-badge-3d-player"]` rendered visibly at bottom-left (`x=12, y=730.88`, `202×30.63`) displaying `ACTIVE POLICY` / `Policy: Emergency Equipment Override`.
  - Clicking the badge opened `CardInspectorModal` (`Executive Exemption`, `Template: emergency_override`).
  - Active Policy badge persisted across Turn 3 -> Turn 4 Operational Action in 3D Arena.
- **Host-Verified Visual Evidence (Tier 2):** `<appDataDir>/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/0e61372d-f528-4c50-9a26-0813ffbd3479/final_step_34.png`.
- **Browser Console Errors Across All Live Matches:** `0`.

---

## 5. STAGE 7 + FINAL GAMEPLAY ACCEPTANCE AUDIT 2D SECTION (`2026-11-20`, BROWSER PASS A -> PHASE 6 REPAIRS -> BROWSER PASS B)

Following Stage 7 Gates 2–6 (which made **Polished 2D Board** the default view mode per Decision A while retaining the `2D BOARD / 3D ARENA` toggle, implemented Decision B `DOODLE FRONT` Option 1A friendly targeting, and implemented Decision C initial stats for `Dave` `+2` Buffer, `First-Year Audit Intern` `2/3`, and `Prof. Hendershot` `3/5`), a full two-pass live 2D browser acceptance audit was executed at `http://localhost:3000/` in Chromium (`1440×900`, `0` console errors, `0` page errors).

### 5.1 Browser Pass A (`0ffa11b1-73da-47cd-a121-bb55a6fd7cbd`, Gemini 3.8 Flash, `2026-11-20T19:39Z–20:09Z`)

#### Pass A Defects Exposed
1. **`.battlefield-table-tilted` 3D CSS Perspective Hit-Testing Distortion (`src/index.css`):** `transform: rotateX(10deg); transform-style: preserve-3d;` on the 2D table wrapper caused Chromium pointer `.click()` and `mouse.click()` no-ops on `START SHIFT`, `END TURN`, `RESERVE (0 SH)`, 2D bay target slots, and `QueueConveyor` targetable tickets (`focus + Enter` and `dragTo` worked as workarounds in Pass A).
2. **`DOODLE FRONT` Raw Card ID Prompt & 2D Bay Target Soft-Lock:** Authorizing `DOODLE FRONT` (`play-1794936285427-ydpie`, 3 Shift) on Turn 7 of Match #1 displayed `TARGET REQUIRED: Select target for play-1794936285427-ydpie` (raw storage ID instead of card title) and soft-locked when 2D bay pointer clicks failed to resolve the pending target.
3. **`Overdue Equipment Red Notice` 2D Queue Ticket Click No-Op:** On Turn 10 of Match #2 (`bw-match-1066`), clicking `#BK-p2_2` (`CLICK TO TARGET`) directly in 2D Board did not fire; toggling to 3D Arena immediately allowed clicking `#BK-p2_2` (`3 -> 4 TURNS`).
4. **`ANIME LIGHT METER` Legacy Imported Work Study Rejection:** Authorizing `ANIME LIGHT METER` (`Helping Hand: Give a Work Study card +2/+2`) with imported Work Study character `DIANA` (`1/2`) on board failed with `"Requires a valid legal target"` because legacy IndexedDB imported `CHARACTER` records omitted explicit `isWorkStudy: true`.
5. **Cosmetic Player Supervisor Portrait (Non-Blocking, Tracked for Stage 9):** Match #2 (`Audit Random Match 2`) used `Maya, Equipment Warden` as deck Supervisor, while the P1 alcove portrait continued to display `Dave (Lead Technician)`.

#### Match #1 (`bw-match-1476`) — `2026-11-20T19:43:51.478Z`
- **Launch Path:** Main Menu -> `Start a New Game` -> `Audit Random Match 1` / `Level 1: First Year` (`FIRST_YEAR`) / `Film Studio Soundstage` (`FILM_STUDIO`) -> Default `2D BOARD`.
- **Match Telemetry:** `matchId: "bw-match-1476"`, `prngSeed: 390506205`, `p2.seed: 390506205`.
- **Mid-Match 2D <-> 3D Toggle Check:** Toggled `2D BOARD -> 3D ARENA -> 2D BOARD` cleanly on Turn 3 over canonical shared state (`0` errors).
- **Turns & Cards Exercised Live (Turns 1–7):**
  - Player deployed/authorized `Sarah, Cable Wrangler`, `Projector Bulb Catastrophe`, **`DYLAN WRAY FRONT`** (deployed Turn 3, fought Turn 4 — previously not drawn in browser), `Senior Archivist Eleanor`, **`Admin Walkie-Talkie (Channel 3)`** (equipped onto `Senior Archivist Eleanor` Turn 4 — previously not drawn in browser), `NOLAN RYAN`, `Industrial Gaffer Tape`, `GRIFF FRONT` (`+1/+5`), `First-Year Audit Intern`, and `DOODLE FRONT` (Turn 7 soft-lock that triggered Phase 6 fix, at `Maya 17/30`, `Dave 30/30`).
  - AI deployed/queued `Sarah, Cable Wrangler`, `ELIZA FRONT`, **`Freelance Studio Grip`** (previously not drawn in browser), `First-Year Audit Intern`, `NOLAN RYAN`, `TOBY FRONT`, and queued `#BK-p2_1 GRIFF FRONT` & `#BK-p2_2 High-Gain Shotgun Boom Rig`.
- **Complete Match #1 Human (`p1`) & AI (`p2`) 30-Card Manifests & Legality Checks:**
  - **Human `p1` (`Audit Random Match 1`, `deck_1795203663698_d5fd9`):** `totalCards: 30`, `supervisorCount: 1`, `nonSupervisorCount: 29`, `uniqueNonSupervisorCount: 18`, `maxCopiesFound: 2`, `officialCardCount: 16`, `importedCardCount: 14`.
    - **Legality Checks (5/5 PASS):** `exact30Cards: true`, `exact1Supervisor: true`, `exact29NonSupervisors: true`, `max2CopiesPerTitle: true`, `min15UniqueNonSupervisors: true`, `allPassed: true`.
    - **30-Card List:** `Dave, Patch Bay Maestro` (`dave_maestro`) ×1 [SUPERVISOR], `First-Year Audit Intern` (`audit_intern`) ×2, `Sub-Basement Asset Drone` (`asset_tag_drone`) ×1, `Industrial Gaffer Tape` (`gaffer_tape`) ×2, `Emergency Coffee Stash (Red Bull Reserve)` (`red_bull_stash`) ×1, `Sarah, Cable Wrangler` (`sarah_cable`) ×2, `Admin Walkie-Talkie (Channel 3)` (`admin_walkie_talkie`) ×2, `Emergency Equipment Override` (`emergency_override`) ×1, `Senior Archivist Eleanor` (`senior_archivist`) ×2, `Projector Bulb Catastrophe` (`bulb_catastrophe`) ×2, `ALI FRONT` (`play-1794948136285-6zqov`) ×2, `BOOKING CENTER BABY FRONT` (`play-1795099823926-ldmhe`) ×1, `DYLAN WRAY FRONT` (`play-1794947942127-163c3`) ×2, `CARRARA FRONT` (`play-1794948152723-5r8xm`) ×2, `ELIZA FRONT` (`play-1794947957202-xu7nh`) ×1, `DOODLE FRONT` (`play-1794936285427-ydpie`) ×2, `STERN CARRARA FRONT` (`play-1794936230690-ifpu0`) ×2, `GRIFF FRONT` (`play-1794936364100-rqhv3`) ×1, `NOLAN RYAN` (`play-1794948004988-xfteo`) ×1.
  - **AI `p2` (`AI Roster · FIRST YEAR (Maya, Equipment Warden)`, `ai_deck_first_year_1795203831470_6205`, `seed: 390506205`):** `totalCards: 30`, `supervisorCount: 1`, `nonSupervisorCount: 29`, `uniqueNonSupervisorCount: 22`, `maxCopiesFound: 2`, `officialCardCount: 17`, `importedCardCount: 13`.
    - **Legality Checks (5/5 PASS):** `exact30Cards: true`, `exact1Supervisor: true`, `exact29NonSupervisors: true`, `max2CopiesPerTitle: true`, `min15UniqueNonSupervisors: true`, `allPassed: true`.
    - **30-Card List:** `Maya, Equipment Warden` (`maya_warden`) ×1 [SUPERVISOR], `Sub-Basement Asset Drone` (`asset_tag_drone`) ×2, `First-Year Audit Intern` (`audit_intern`) ×1, `DIANA` (`play-1794936333201-6c73d`) ×1, `ALI FRONT` (`play-1794948136285-6zqov`) ×1, `ROB AMBROSE AUDU FRONT` (`play-1794936160651-l42m8`) ×1, `Sarah, Cable Wrangler` (`sarah_cable`) ×1, `TOBY FRONT` (`play-1794932777141-46f01`) ×2, `ELIZA FRONT` (`play-1794947957202-xu7nh`) ×1, `JAMES FRONT` (`play-1794947964629-vllp9`) ×1, `Broadcast 4K Camera Rig` (`broadcast_camera`) ×2, `NOLAN RYAN` (`play-1794948004988-xfteo`) ×1, `UNDEAD SPENCER FRONT` (`play-1794948211131-49jl7`) ×2, `Freelance Studio Grip` (`freelance_grip`) ×1, `Industrial Gaffer Tape` (`gaffer_tape`) ×1, `Lost Master Key Fob` (`lost_key_fob`) ×1, `Admin Walkie-Talkie (Channel 3)` (`admin_walkie_talkie`) ×1, `High-Gain Shotgun Boom Rig` (`shotgun_boom_rig`) ×1, `GRIFF FRONT` (`play-1794936364100-rqhv3`) ×2, `Emergency Equipment Override` (`emergency_override`) ×1, `Dark Roast on the Soundcraft` (`coffee_spill`) ×2, `Projector Bulb Catastrophe` (`bulb_catastrophe`) ×2, `ANIME LIGHT METER` (`play-1795099793550-v6cen`) ×1.

#### Match #2 (`bw-match-1066`) — `2026-11-20T19:57:11.066Z` -> `SHIFT CITATION` Defeat (`0–21 HP`)
- **Launch Path:** Main Menu -> `Start a New Game` -> `Audit Random Match 2` / `Level 3: Technologist` (`TECHNOLOGIST`) / `Media Equipment Rental Centre` (`RENTAL_CENTRE`) -> Default `2D BOARD`.
- **Match Telemetry:** `matchId: "bw-match-1066"`, `prngSeed: 3050147564`, `p2.seed: 3050147564`.
- **Turns & Cards Exercised Live (Turns 1–12 to `SHIFT CITATION` Defeat):**
  - Player deployed/authorized `Lost Master Key Fob`, `JAMES FRONT`, `Marcus, Audio Wizard`, `Maya, Equipment Warden` (deployed by Player on Turn 4 to Bay 3), **`Prof. Hendershot (Guest Lecturer)`** (deployed Turn 5, `4/3` — previously not drawn in browser), **`DRE FRONT`** (`4/5`, deployed Turn 6, `Cap Stone Order` dealt 2 AoE damage — previously not drawn in browser), `High-Gain Shotgun Boom Rig`, `Forest of Century Stands`, **`AUDIO DISTRUPTION TOBIAS`** (deployed Turn 8, `2/3` — previously not drawn in browser), `Double-Booked Studio 4B` (Turn 8), `Dark Roast on the Soundcraft` (Turn 9), `Overdue Equipment Red Notice` (Turn 10, resolved onto `#BK-p2_2` via 3D toggle `3 -> 4 TURNS`), `DIANA`, and `ROB AMBROSE AUDU FRONT`.
  - AI deployed `Maya, Equipment Warden` (enforcing `+1` Shift deploy tax on Player's Turn 11 `DIANA` `1 -> 2` Shift), `JENNA DODMAN FRONT`, `ELIZA FRONT`, `LASERS FRONT`, and `GRIFF FRONT`.
  - Completed Turn 12 to **`SHIFT CITATION` Defeat** (`Final Player Health: 0`, `Opponent: 21`, `Turns Clocked: 12`), verified post-game backdrop click lockout (`ELEMENT_OCCLUDED`) and clean `Return to Main Menu` (`final_step_254.png`).
- **Complete Match #2 Human (`p1`) & AI (`p2`) 30-Card Manifests & Legality Checks:**
  - **Human `p1` (`Audit Random Match 2`, `deck_1795204470858_jhtet`):** `totalCards: 30`, `supervisorCount: 1`, `nonSupervisorCount: 29`, `uniqueNonSupervisorCount: 20`, `maxCopiesFound: 2`, `officialCardCount: 17`, `importedCardCount: 13`.
    - **Legality Checks (5/5 PASS):** `exact30Cards: true`, `exact1Supervisor: true`, `exact29NonSupervisors: true`, `max2CopiesPerTitle: true`, `min15UniqueNonSupervisors: true`, `allPassed: true`.
    - **30-Card List:** `Maya, Equipment Warden` (`maya_warden`) ×1 [SUPERVISOR], `Broadcast 4K Camera Rig` (`broadcast_camera`) ×1, `Marcus, Audio Wizard` (`marcus_audio`) ×2, `Freelance Studio Grip` (`freelance_grip`) ×2, `Prof. Hendershot (Guest Lecturer)` (`prof_hendershot`) ×1, `Dark Roast on the Soundcraft` (`coffee_spill`) ×2, `Forest of Century Stands` (`c_stand_forest`) ×1, `Double-Booked Studio 4B` (`double_booked_studio`) ×2, `Overdue Equipment Red Notice` (`overdue_red_notice`) ×1, `Assistant Booking Coordinator` (`assistant_booking_coord`) ×2, `High-Gain Shotgun Boom Rig` (`shotgun_boom_rig`) ×1, `Lost Master Key Fob` (`lost_key_fob`) ×1, `TOBY FRONT` (`play-1794932777141-46f01`) ×2, `ROB AMBROSE AUDU FRONT` (`play-1794936160651-l42m8`) ×2, `DIANA` (`play-1794936333201-6c73d`) ×2, `JAMES FRONT` (`play-1794947964629-vllp9`) ×1, `JENNA DODMAN FRONT` (`play-1794948166020-ghdwq`) ×1, `DRE FRONT` (`play-1794936323138-bhvy5`) ×1, `LASERS FRONT` (`play-1794948176870-qp99q`) ×1, `ANIME LIGHT METER` (`play-1795099793550-v6cen`) ×2, `AUDIO DISTRUPTION TOBIAS` (`play-1795099940950-6mu8i`) ×1.
  - **AI `p2` (`AI Roster · TECHNOLOGIST (Maya, Equipment Warden)`, `ai_deck_technologist_1795204631063_7564`, `seed: 3050147564`):** `totalCards: 30`, `supervisorCount: 1`, `nonSupervisorCount: 29`, `uniqueNonSupervisorCount: 18`, `maxCopiesFound: 2`, `officialCardCount: 12`, `importedCardCount: 18`.
    - **Legality Checks (5/5 PASS):** `exact30Cards: true`, `exact1Supervisor: true`, `exact29NonSupervisors: true`, `max2CopiesPerTitle: true`, `min15UniqueNonSupervisors: true`, `allPassed: true`.
    - **30-Card List:** `Maya, Equipment Warden` (`maya_warden`) ×1 [SUPERVISOR], `ALI FRONT` (`play-1794948136285-6zqov`) ×1, `DYLAN WRAY FRONT` (`play-1794947942127-163c3`) ×1, `ELIZA FRONT` (`play-1794947957202-xu7nh`) ×2, `STERN CARRARA FRONT` (`play-1794936230690-ifpu0`) ×2, `JENNA DODMAN FRONT` (`play-1794948166020-ghdwq`) ×1, `NOLAN RYAN` (`play-1794948004988-xfteo`) ×2, `DRE FRONT` (`play-1794936323138-bhvy5`) ×2, `LASERS FRONT` (`play-1794948176870-qp99q`) ×2, `AUDIO DISTRUPTION TOBIAS` (`play-1795099940950-6mu8i`) ×1, `Industrial Gaffer Tape` (`gaffer_tape`) ×2, `Admin Walkie-Talkie (Channel 3)` (`admin_walkie_talkie`) ×1, `High-Gain Shotgun Boom Rig` (`shotgun_boom_rig`) ×2, `GRIFF FRONT` (`play-1794936364100-rqhv3`) ×2, `Emergency Equipment Override` (`emergency_override`) ×2, `Emergency Coffee Stash (Red Bull Reserve)` (`red_bull_stash`) ×2, `Overdue Equipment Red Notice` (`overdue_red_notice`) ×1, `Double-Booked Studio 4B` (`double_booked_studio`) ×1, `DOODLE FRONT` (`play-1794936285427-ydpie`) ×2.

---

### 5.2 Phase 6 Surgical Repairs (`sonnet-audit-fixer`, Claude Sonnet 5.5, `2026-11-20T20:14Z`)

To resolve all 4 functional defects exposed in Browser Pass A before running Browser Pass B:
1. **`src/index.css`:** Flattened `.battlefield-table-tilted` from `transform: rotateX(10deg); transform-style: preserve-3d;` to `transform: none;` (preserving the class name), eliminating 3D CSS perspective hit-testing distortion in 2D Board mode.
2. **`src/ui/components/EndTurnButton.tsx`:** Added `e.stopPropagation()` on click and `pointer-events-none` on the decorative pulsing LED indicator.
3. **`src/ui/components/QueueConveyor.tsx`:** Added `e.stopPropagation()` on `RESERVE` and ticket click handlers, `pointer-events-none` on the ping indicator dot, and `tabIndex={0}` + `Enter`/`Space` keyboard accessibility on eligible target tickets.
4. **`src/ui/screens/BattlefieldScreen.tsx`:** Added `e.stopPropagation()` on player and opponent 2D bay click handlers plus `tabIndex` + `Enter`/`Space` accessibility for pending target bays.
5. **`src/ui/archive/matchBridge.ts`:** Resolved `sourceCardName` for `pendingDecision` via `pendingContinuation.incidentCard` / `convertInstanceToGameView` / `cardRegistry` / `getBuiltInCard`, replacing raw ID `play-1794936285427-ydpie` with `'DOODLE FRONT'`.
6. **`src/ui/archive/cardCompatibilityValidator.ts`:** Treated legacy unclassified non-Supervisor, non-Faculty imported `CHARACTER` records as `isWorkStudy: true, subtype: 'WORK_STUDY'` while preserving strict rejections for `Supervisor`, `Faculty`, explicit `isWorkStudy: false`, and `EQUIPMENT`.
7. **`src/ui/archive/tests/final_audit_repairs.test.ts` (NEW):** Added **3 / 3** passing behavioral regression tests, advancing the full suite from `1,126 / 369` to **`1,129 / 1,129` tests across `370` suites** (`npx tsc --noEmit` `0` errors).

---

### 5.3 Browser Pass B (`db5ff22a-fe48-4b45-9796-102ecf1329a3`, Gemini 3.8 Flash, `2026-11-20T20:16Z–21:07Z`)

#### Match #3 (`bw-match-7174`) + Retry Shift #1 & Retry Shift #2 -> `SHIFT VICTORY` (`25–0 HP`)
- **Launch Path:** Main Menu -> `Start a New Game` -> `Audit Coverage Match 3` / `Level 1: First Year` (`FIRST_YEAR`) / `Christmas Fantasy Battlefield` (`CHRISTMAS_FANTASY`) -> **100% in `2D BOARD`** (`1440×900`, `0` console/page errors, real pointer `.click()` throughout — zero keyboard `Enter` workarounds, zero `3D ARENA` toggles).
- **Match Telemetry:** `matchId: "bw-match-7174"`, `capturedAt: "2026-11-20T20:19:27.175Z"`, `prngSeed: 3072988776`, `p2.seed: 3072988776`.
- **Match Sequence & Transparent Rematch Note:**
  - **Initial Shift (`bw-match-7174`, 24 Turns):** Exercised repaired 2D interactions (`DOODLE FRONT` Turn 2, `Emergency Equipment Override` with active queue ticket `#BK-p1_2` Turn 11, `ANIME LIGHT METER` on `DIANA` Turns 13 & 17, `BOOKING CENTER BABY FRONT` Turns 3 & 20, `Broadcast 4K Camera Rig`, `Admin Walkie-Talkie`, `Dave` heal); ended in `SHIFT CITATION` (`0–9 HP`) while holding `Overdue Equipment Red Notice` waiting for an AI queue ticket.
  - **Retry Shift #1 (9 Turns via `New Shift / Rematch` button):** Verified `Overdue Equipment Red Notice` directly in **2D BOARD** on Turn 8 clicking AI ticket `#BK-p2_2` (`AUDIO DISTRUPTION TOBIAS`, `3 -> 4 TURNS`) and `BOOKING CENTER BABY FRONT` silencing `TOBY FRONT` (`4/9 GUARD -> 3/4 SILENCED`) and `Prof. Hendershot`.
  - **Retry Shift #2 (9 Turns via `New Shift / Rematch` button -> `SHIFT VICTORY` `25–0 HP`):**
    - **T1:** Deployed `Freelance Studio Grip` (Bay 1).
    - **T2:** Grip cleared AI Drone (`0` dmg taken via `Heavy Rigging`); deployed `Sub-Basement Asset Drone` (Bay 2); delayed AI queue ticket `#BK-p2_1` (`DOODLE FRONT`) with `Overdue Equipment Red Notice` directly in 2D Board.
    - **T3:** Grip traded into `Senior Archivist Eleanor`; deployed `Dave, Patch Bay Maestro` (Bay 3) and healed Grip (`2/4 -> 4/4`).
    - **T4:** Cleared AI `Maya, Equipment Warden (3/6 GUARD)` with Dave + Grip; `Sub-Basement Asset Drone` struck Maya directly (`30 -> 29 HP`); deployed `Prof. Hendershot` + second `Sub-Basement Asset Drone`.
    - **T5:** Deployed `Prof. Hendershot` (Bay 1) and `Sarah, Cable Wrangler` (Bay 2).
    - **T6:** `Prof. Hendershot` + `Sarah` struck Maya (`29 -> 22 HP`); deployed `Broadcast 4K Camera Rig` (Bay 3 VIP) + `Industrial Gaffer Tape` (`GUARD`) and `First-Year Audit Intern` (Bay 4).
    - **T7:** Equipped `Admin Walkie-Talkie (Channel 3)` onto `Broadcast 4K Camera Rig` (`2/2 -> 3/4 GUARD`); `Prof. Hendershot`, `Sarah`, `Broadcast 4K Camera Rig`, and `First-Year Audit Intern` all struck Maya directly (`22 -> 10 HP`).
    - **T8:** Authorized `ANIME LIGHT METER` on `First-Year Audit Intern` (`2/2 -> 4/4`); `Prof. Hendershot` + `Intern` struck Maya (`10 -> 2 HP`).
    - **T9:** `First-Year Audit Intern` (`4/4`) struck Maya directly (`2 -> 0 HP`), triggering **`SHIFT VICTORY`** (`AUDIT PASSED`, `Final Player Health: 25`, `Opponent: 0`, `Turns Clocked: 9`, `final_step_337.png`). Clicked `Return to Main Menu` via normal `.click()` and returned cleanly to `http://localhost:3000/` Main Menu.
  - *(Transparency Note: Retry Shift #1 and Retry Shift #2 were launched via the post-match modal's `New Shift / Rematch` button using the same `Audit Coverage Match 3` configuration; separate Dev Diagnostics `matchId` strings were not individually extracted after clicking `New Shift / Rematch`.)*
- **Complete Match #3 (`bw-match-7174`) Human (`p1`) & AI (`p2`) 30-Card Manifests & Legality Checks:**
  - **Human `p1` (`Audit Coverage Match 3`, `deck_1795205883911_axli9`):** `totalCards: 30`, `supervisorCount: 1`, `nonSupervisorCount: 29`, `uniqueNonSupervisorCount: 17`, `maxCopiesFound: 2`, `officialCardCount: 21`, `importedCardCount: 9`.
    - **Legality Checks (5/5 PASS):** `exact30Cards: true`, `exact1Supervisor: true`, `exact29NonSupervisors: true`, `max2CopiesPerTitle: true`, `min15UniqueNonSupervisors: true`, `allPassed: true`.
    - **30-Card List:** `Dave, Patch Bay Maestro` (`dave_maestro`) ×1 [SUPERVISOR], `Sarah, Cable Wrangler` (`sarah_cable`) ×1, `Broadcast 4K Camera Rig` (`broadcast_camera`) ×2, `Industrial Gaffer Tape` (`gaffer_tape`) ×1, `Emergency Equipment Override` (`emergency_override`) ×2, `Freelance Studio Grip` (`freelance_grip`) ×2, `First-Year Audit Intern` (`audit_intern`) ×2, `Prof. Hendershot (Guest Lecturer)` (`prof_hendershot`) ×2, `Sub-Basement Asset Drone` (`asset_tag_drone`) ×2, `Admin Walkie-Talkie (Channel 3)` (`admin_walkie_talkie`) ×2, `Overdue Equipment Red Notice` (`overdue_red_notice`) ×2, `Assistant Booking Coordinator` (`assistant_booking_coord`) ×1, `Emergency Coffee Stash (Red Bull Reserve)` (`red_bull_stash`) ×1, `DOODLE FRONT` (`play-1794936285427-ydpie`) ×2, `DIANA` (`play-1794936333201-6c73d`) ×2, `ANIME LIGHT METER` (`play-1795099793550-v6cen`) ×2, `BOOKING CENTER BABY FRONT` (`play-1795099823926-ldmhe`) ×2, `UNDEAD SPENCER FRONT` (`play-1794948211131-49jl7`) ×1.
  - **AI `p2` (`AI Roster · FIRST YEAR (Maya, Equipment Warden)`, `ai_deck_first_year_1795205967170_8776`, `seed: 3072988776`):** `totalCards: 30`, `supervisorCount: 1`, `nonSupervisorCount: 29`, `uniqueNonSupervisorCount: 18`, `maxCopiesFound: 2`, `officialCardCount: 17`, `importedCardCount: 13`.
    - **Legality Checks (5/5 PASS):** `exact30Cards: true`, `exact1Supervisor: true`, `exact29NonSupervisors: true`, `max2CopiesPerTitle: true`, `min15UniqueNonSupervisors: true`, `allPassed: true`.
    - **30-Card List:** `Maya, Equipment Warden` (`maya_warden`) ×1 [SUPERVISOR], `Sub-Basement Asset Drone` (`asset_tag_drone`) ×2, `First-Year Audit Intern` (`audit_intern`) ×2, `DIANA` (`play-1794936333201-6c73d`) ×2, `ROB AMBROSE AUDU FRONT` (`play-1794936160651-l42m8`) ×2, `Sarah, Cable Wrangler` (`sarah_cable`) ×2, `Assistant Booking Coordinator` (`assistant_booking_coord`) ×1, `ELIZA FRONT` (`play-1794947957202-xu7nh`) ×1, `Senior Archivist Eleanor` (`senior_archivist`) ×2, `JENNA DODMAN FRONT` (`play-1794948166020-ghdwq`) ×2, `Broadcast 4K Camera Rig` (`broadcast_camera`) ×1, `LASERS FRONT` (`play-1794948176870-qp99q`) ×2, `Industrial Gaffer Tape` (`gaffer_tape`) ×1, `Admin Walkie-Talkie (Channel 3)` (`admin_walkie_talkie`) ×1, `GRIFF FRONT` (`play-1794936364100-rqhv3`) ×2, `Emergency Equipment Override` (`emergency_override`) ×1, `Dark Roast on the Soundcraft` (`coffee_spill`) ×2, `Emergency Coffee Stash (Red Bull Reserve)` (`red_bull_stash`) ×1, `DOODLE FRONT` (`play-1794936285427-ydpie`) ×2.

---

## 6. TIERS 3, 4 & 5 EVIDENCE: ENGINE SIMULATIONS, UNIT/INTEGRATION TESTS & SOURCE INSPECTION

- **Tier 3 — Deterministic Engine Simulation (`src/engine/tests/fresh_match_card_matrix.test.ts`):** Uses `prngSeed: 42` through `executeAppLaunchMatch` + `LiveGameController` in Node.js (NOT a browser test). Verified **2 / 2 pass** across consecutive runs (0 flakiness).
- **Tier 4 — Priority 4A Repair Regression Suite (`src/engine/tests/gameplay_audit_repairs.test.ts`):** **11 / 11 pass** covering `CAPACITY_TRIAGE`, `QUEUE_TICKET` `eligibleTicketIds`, behavioral `OPPONENT_SUPERVISOR` -> `'p2'` resolution & morale damage (Test 1b), `AttachedEquipmentView` bonus fields, `Industrial Gaffer Tape` Front Desk Guard, `validateImportedCard` new official triggers/effects/filters, queue `slotId` non-collision, `Telephoto Zoom` persistence, `temporaryBuffAttack`/`Health` preservation, behavioral `freelance_grip` combat damage reduction (Test 8), and sparse-slot `eligibleSlots` mapping (Test 9).
- **Tier 4 — Stage 3 Closure Acceptance Regression Suite (`src/ui/archive/tests/closure_acceptance_repairs.test.ts`):** **7 / 7 pass** (7 suites) covering Policy persistence/replacement/`Forest of Century Stands` `First Responder` attack suppression + 3D Policy HUD badge rendering, `Overdue Equipment Red Notice` queue ticket targeting (`turnsRemaining` +1), `FRIENDLY_SUPERVISOR` (`PLAYER_MORALE` -> `'p1'`) vs `ENEMY_SUPERVISOR` (`OPPONENT_MORALE` -> `'p2'`) target routing, `CAPACITY_TRIAGE` 10/10 full-board overflow (`REROUTE_TO_HAND` / `DISCARD_TO_BREAKROOM` / `RETIRE_EXISTING`), Victory & Defeat post-game action lockout (`isMatchFinished`), and Imported Card full lifecycle.
- **Tier 4 — Stage 7 Gate 4 & Gate 5 Regression Suites (`src/engine/tests/stage7_gate4_spell_equip_repairs.test.ts` & `src/engine/tests/stage7_gate5_approved_cards.test.ts`):** **11 / 11 pass** and **7 / 7 pass** covering `E-1..E-30` repairs, Decision B (`DOODLE FRONT` Option 1A), Decision C (`Dave` `+2` Buffer, `Audit Intern` `2/3`, `Prof. Hendershot` `3/5`), and negative HOLD guards.
- **Tier 4 — Phase 6 Final Audit Repair Suite (`src/ui/archive/tests/final_audit_repairs.test.ts`):** **3 / 3 pass** covering `.battlefield-table-tilted` 2D flattening, `DOODLE FRONT` readable `sourceCardName` resolution, and `ANIME LIGHT METER` legacy Work Study compatibility.
- **Tier 4 — Full Repository Test Suite:** **1,129 / 1,129 tests pass across 370 suites** (`node --import tsx --test "src/**/tests/**/*.test.ts"`).
- **Tier 4 — TypeScript & Production Build:** `npx tsc --noEmit` exits `0` (**0 errors**); `npm run build` succeeds in **`473ms`**.
- **Tier 5 — Independent Read-Only Source Inspections:** Executed by `argon-card-auditor`, `hydrogen-reviewer-p1`, `hydrogen-final-reviewer`, `perf-lighting-architect`, `ui-responsive-specialist`, `spell-equip-auditor`, and `hydrogen-stage7-gate6`.

---

## 7. HONEST LIMITATIONS / NOT YET OBSERVED IN BROWSER (ENTERING STAGE 8 GATES 2–7)

1. **Exact Browser Card Coverage Tally (`40` Played/Observed on Battlefield + `1` Drawn in Hand = `41 / 41` Seen in Match out of `41` Collection Cards):**
   - **Official Built-In Cards (22 total):** **22 / 22 (`100%`)** have now been directly deployed/authorized or resolved on the live browser battlefield (**21 `BROWSER-VERIFIED`** played directly by Player + **1** `Senior Archivist Eleanor` played by both Player in `bw-match-1476` T4 and AI in `bw-match-3178` T6 / `bw-match-7174` T20 = **22 / 22** live on board).
   - **Imported Physical Cards (19 total):** **18 / 19** were directly deployed/authorized or observed on the live browser battlefield (**14 `BROWSER-VERIFIED`** played directly by Player + **4 `OBSERVED (AI)`** deployed by AI), while **1 / 19** (**`UNDEAD SPENCER FRONT`**, `play-1794948211131-49jl7`, 10 Shift `9/9`) was **drawn and inspected in hand (not played live onto the battlefield)** in `bw-match-9985` Turn 3 and `Audit Coverage Match 3` Pass B (queued for Stage 8 Gate 6 live deployment).
   - Every single card row is accounted for across Collection Presence, Deck Inclusion, Draw, Play, and Effect Resolution in `CARD_GAMEPLAY_VERIFICATION_MATRIX.md`.
2. **6 Mechanics Verified via Automated Behavioral Tests Rather Than Live Browser Triggering (Queued for Stage 8 Gate 5):**
   - *(Note: `Emergency Equipment Override` with an active player queue ticket `#BK-p1_2` and `Overdue Equipment Red Notice` directly in 2D Board were both closed live in Browser Pass B!)*
   - The remaining 6 unit-tested edge cases not yet triggered in a live browser match are:
     1. `CAPACITY_TRIAGE` at a 10/10 full board (`REROUTE_TO_HAND` / `DISCARD_TO_BREAKROOM` / `RETIRE_EXISTING`).
     2. Dynamic bays `6–10` expansion (>5 units on one side) and contraction when units clock out.
     3. `FRIENDLY_SUPERVISOR` (`PLAYER_MORALE` click on Player 1's `HeroPortrait`).
     4. Burnout Fatigue morale damage when drawing from an empty 0-card deck.
     5. Hand Cap 8 overdraw burn to Breakroom/Discard when drawing at 8 cards in hand.
     6. Max-2-Equipment attachment rejection when attempting to attach a 3rd equipment card to a unit already holding 2 attachments.
3. **AI Difficulty Tiers 4–6 Live 2D Acceptance (Queued for Stage 8 Gate 7):**
   - Tiers 1 (`First Year`), 2 (`Work Study`), 3 (`Technologist`), and 6 (`Thesis Defence` in 3D Run B `bw-match-5780`) have been run live; Tiers 4 (`Coordinator`), 5 (`Department Head`), and 6 (`Thesis Defence`) are queued for live 2D browser acceptance runs in Stage 8 Gate 7.
4. **Frozen Director `HOLD` Items:** All 9 `HOLD` items remain strictly untouched and guarded by automated negative assertions in `stage7_gate5_approved_cards.test.ts` (tracked in `OVERNIGHT_REMAINING_WORK.md`).
