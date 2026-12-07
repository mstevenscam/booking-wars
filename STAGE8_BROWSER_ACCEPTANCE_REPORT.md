# BOOKING WARS — STAGE 8 BROWSER ACCEPTANCE REPORT

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Stage:** Stage 8 — Gates 5 & 6 Live Browser Acceptance  
**Date:** 2026-11-23  
**Browser Runtime:** Live 2D Default Battlefield (`1440×900` viewport, real pointer/click UI only, zero DevTools/state-mutation shortcuts)

---

## 1. Executive Summary

All six Stage 8 Gate 5 edge-case scenarios were executed in a live browser on an **isolated clean-profile origin** (`http://127.0.0.1:3098/`, zero access to user `http://localhost:3000/` data) across two sequential passes:
- **Pass 5A (`98bd79b5-4d69-4021-96d7-b4de06b6f3e2`):** Scenarios 1, 2, 3, 5, and 6 — `0` console errors.
- **Pass 5B (`9514a345-746c-4f80-a9bf-31727f4a410b`):** Scenario 4 (Burnout Fatigue from 0-card deck) — `0` console errors.

| Scenario | Mechanic Tested | Live Browser Status | Automated Test Reference | Console Errors |
| :---: | :--- | :---: | :--- | :---: |
| **1** | **Capacity Triage at 10/10** (banner, queued `CAPACITY_TRIAGE` modal, direct 11th play rejection, contraction) | **PASS** | `src/engine/tests/capacity_triage.test.ts`, `src/ui/archive/tests/closure_acceptance_repairs.test.ts` | `0` |
| **2** | **Dynamic Battlefield Expansion & Contraction** (`5 → 6 → 7 → 8 → 9 → 10` expansion, `10 → 9 → 8` contraction, independent opponent lanes) | **PASS** | `src/ui/archive/tests/stage_a_dynamic_bays.test.ts` | `0` |
| **3** | **`FRIENDLY_SUPERVISOR` Targeting** | **PASS (Auto-Heal) / BLOCKED (Interactive Manual Modal)** | `src/ui/archive/tests/closure_acceptance_repairs.test.ts` (Test 3) | `0` |
| **4** | **Burnout Fatigue from 0-Card Deck** (escalating `-1 HP`, `-2 HP` ticks, zero stall/loop) | **PASS** | `src/engine/tests/burnout_fatigue.test.ts` | `0` |
| **5** | **Hand Cap 8 Overdraw Burn** (hand stays at 8, deck decrements, discard increments) | **PASS** | `src/engine/tests/hand_cap.test.ts` | `0` |
| **6** | **Maximum Two Equipment Attachments** (3rd equipment highlight suppressed, click rejected, `0` Shift spent) | **PASS** | `src/engine/tests/equipment_limits.test.ts`, `src/ui/archive/tests/stage7_gate4_spell_equip.test.ts` | `0` |

> **Honest Status Note on Scenario 3:** Live browser gameplay verified `Assistant Booking Coordinator` (`bw-c-019`, *Happy Vicky*, `targetFilter: 'FRIENDLY_SUPERVISOR'`) restoring `+2 Player Health` to the player's Supervisor (`19 → 21`) while leaving Opponent HP unchanged (`30/30`). However, **no card in the approved 41-card pool** configures `requiresManualTarget: true` with `targetFilter: 'FRIENDLY_SUPERVISOR'`. Per Stage 8 acceptance rules, interactive manual `FRIENDLY_SUPERVISOR` targeting is **not** marked `PASS` based on unit tests alone; it is explicitly documented as **`BLOCKED` in normal gameplay** unless a future approved card uses manual `FRIENDLY_SUPERVISOR` selection.

---

## 2. Clean-Profile Test Deck Setup (Gate 5)

- **Origin:** `http://127.0.0.1:3098/` (isolated Vite instance, zero imported cards, zero user `localhost:3000` data touched).
- **Saved Deck:** `Stage 8 Edge Test A` (`30 / 30 Cards`, `Valid Roster`, 100% official built-in cards, assembled via the Deck Builder UI).
- **Opponent:** `Level 1: First Year` (`Maya (Equipment Warden) · Compliance Auditor`).
- **Minor UI Observation (Backlog Only):** `Prof. Hendershot (Guest Lecturer)` displays an `ON BREAK` badge in the catalog (`isExhausted: true` in `mock_controller.ts`), though clicking it still added both copies cleanly to the roster.

---

## 3. Detailed Gate 5 Scenario Results

### Scenario 1 — Capacity Triage at 10/10 (**PASS**)
- **Initial Conditions:** Turn 19 (`9/10` player bays occupied). Reserved `Broadcast 4K Camera Rig` into the Booking Queue (`1 TURN`), then deployed `Prof. Hendershot (Guest Lecturer)` to Bay 10 (`10/10`).
- **Player Actions:**
  1. Verified 10/10 counter capacity banner.
  2. Advanced to Turn 20 and clicked `START SHIFT` so queued `Broadcast 4K Camera Rig` reached `0 TURNS` against the full `10/10` board.
  3. Inspected the `CAPACITY_TRIAGE` modal and clicked `Reroute to Hand`.
  4. On Turn 20 (`14/10` Shift available), selected `Broadcast 4K Camera Rig` (`5 SH`) from hand and attempted to deploy directly onto occupied Bay 1.
  5. Traded units in combat on Turn 23 to confirm board contraction.
- **Expected vs. Actual:**
  - **10/10 Banner:** Displayed `"FRONT COUNTER AT CAPACITY (10/10) — Cannot deploy additional characters"`.
  - **Queued `CAPACITY_TRIAGE` Modal:** Opened cleanly with `"TARGET REQUIRED: Select target for · broadcast_camera · (Click a friendly unit slot to retire, or choose:)"`, `Reroute to Hand`, `Send to Breakroom`, and 10 clickable `TARGET` friendly bay slots. Clicking `Reroute to Hand` returned `Broadcast 4K Camera Rig` to hand, cleared Booking Queue (`0 Active Reservations`), kept all 10 deployed units intact, and restored Turn 20 `START SHIFT`.
  - **Direct 11th Play Rejection:** No `DEPLOY HERE` bays highlighted (`hasDeployHere: false`). Clicking occupied Bay 1 rejected with `"This position is already occupied! Choose an open Counter Bay."`, `14/10` Shift unchanged, all 10 units intact.
  - **Contraction:** Confirmed `GEAR STAGING LANES 1-10 → 1-9 → 1-8` on Turn 23.
- **Evidence:** Host-verified pass `98bd79b5-4d69-4021-96d7-b4de06b6f3e2` (`http://127.0.0.1:3098`, `final_step_277.png`; intermediate captures `step_250_shot_1_10_of_10_board.png`, `step_252.png`, `step_261_shot_1_direct_11th_selected.png`, `step_261_shot_2_direct_11th_rejected.png`, `step_275_shot_1_contraction_1_10_to_1_9.png`, `step_277_shot_1_contraction_1_9_to_1_8.png`).
- **Console Errors:** `0`.

---

### Scenario 2 — Dynamic Battlefield Expansion & Contraction (**PASS**)
- **Initial Conditions:** Fresh match started with 5 Player Bays (`GEAR STAGING LANES 1-5`) and 5 Opponent Bays (`RETURN INTAKE LANES 1-5`).
- **Player Actions:** Deployed characters sequentially to fill bays `5 → 6 → 7 → 8 → 9 → 10`, then traded characters in combat on Turn 23 to reduce occupied bays `9 → 8 → 7`.
- **Expected vs. Actual:**
  - Filling Bay 5 (Turn 4) revealed `BAY 6 OVERFLOW DOCK` (`GEAR STAGING LANES 1-6`); Opponent stayed `1-5`.
  - Deploying to Bay 6 (Turn 6) → `1-7`; Bay 7 (Turn 8) → `1-8`; Bay 8 (Turn 11) → `1-9`; Bay 9/10 (Turns 12, 19, 22) → `1-10`. Opponent remained `1-5` throughout; zero occupied characters hidden.
  - Contraction (Turn 23): Trading `Sarah` (`3/1`) into Maya's `Eleanor` (`3/5`) dropped occupied bays `9 → 8` (`GEAR STAGING LANES 1-10 → 1-9`). Trading Bay 9 `Eleanor` (`3/3`) into Maya's `Eleanor` (`3/2`) dropped `8 → 7` (`1-9 → 1-8`), keeping all 7 surviving units visible.
- **Evidence:** Host-verified pass `98bd79b5-4d69-4021-96d7-b4de06b6f3e2` (`final_step_277.png`; intermediate captures `step_158.png`, `step_164.png`, `step_170.png`, `step_176.png`, `step_178.png`, `step_250_shot_1_10_of_10_board.png`, `step_275_shot_1_contraction_1_10_to_1_9.png`, `step_277_shot_1_contraction_1_9_to_1_8.png`).
- **Console Errors:** `0`.

---

### Scenario 3 — `FRIENDLY_SUPERVISOR` Targeting (**PASS for Auto-Heal / BLOCKED for Interactive Manual Modal**)
- **Initial Conditions:** Turn 5 active phase, `Player Supervisor HP = 19/30`, `Opponent Supervisor HP = 30/30`, `Shift = 6/6`.
- **Player Actions:** Deployed `Assistant Booking Coordinator` (`3` Shift, `2/5 GUARD`, *Happy Vicky*, `targetFilter: 'FRIENDLY_SUPERVISOR'`) onto Bay 1.
- **Expected vs. Actual:**
  - **Auto-Resolved `FRIENDLY_SUPERVISOR` Heal (PASS):** `Player Supervisor HP` increased `19 → 21` (`+2 HP`), `Opponent Supervisor HP` remained `30/30`, `Shift` updated `6 → 3`.
  - **Interactive Manual `FRIENDLY_SUPERVISOR` Modal (BLOCKED in Normal Gameplay):** No interactive `pendingDecision` modal opened because `Happy Vicky` resolves automatically on deploy, and zero cards in the approved 41-card pool set `requiresManualTarget: true` with `targetFilter: 'FRIENDLY_SUPERVISOR'`. The underlying manual-target handler is covered by automated unit test `src/ui/archive/tests/closure_acceptance_repairs.test.ts` (Test 3), which is recorded as unit-level evidence only and not counted as a live browser pass.
  - **Card Text Discrepancy Observed (Backlog Only):** Printed card text on `Assistant Booking Coordinator` states `"Happy Vicky: Restore 4 Player Health to your Supervisor"`, whereas the engine payload restores `+2 HP`. Documented for future designer review in `STAGE8_REMAINING_WORK.md`; untouched in Stage 8.
- **Evidence:** Host-verified pass `98bd79b5-4d69-4021-96d7-b4de06b6f3e2` (`step_34.png`, `step_39.png`).
- **Console Errors:** `0`.

---

### Scenario 4 — Burnout Fatigue from 0-Card Deck (**PASS**)
- **Initial Conditions:** Fresh match (`Stage 8 Edge Test A` vs `Level 1: First Year`). Played defensively through Turn 25 (`DECK: 1`), drew the final card on Turn 26 `START SHIFT` (`DECK: 0`). Before Turn 27 `START SHIFT`: `Turn = 27`, `Deck = 0`, `Player HP = 23/30`, `Opponent HP = 29/30`, `Hand = 8`.
- **Player Actions:**
  1. Clicked `START SHIFT` on Turn 27 (`DECK: 0`) — **Burnout Fatigue Tick #1**.
  2. Clicked `END TURN`, waited for AI turn to complete, confirmed Turn 28 pre-`START SHIFT` state (`Player HP = 22/30`, `Deck = 0`), then clicked `START SHIFT` — **Burnout Fatigue Tick #2**.
- **Expected vs. Actual:**
  - **Tick #1 (Turn 27):** `Player HP` decremented `23 → 22` (`-1 HP`), `Deck` stayed `0`, Shift refilled to `10/10`, `END TURN` became active cleanly with zero stall/loop.
  - **Tick #2 (Turn 28):** `Player HP` decremented `22 → 20` (`-2 HP` escalating burnout fatigue), `Deck` stayed `0`, Shift refilled to `10/10`, `END TURN` became active cleanly with zero stall/loop.
- **Evidence:** Host-verified pass `9514a345-746c-4f80-a9bf-31727f4a410b` (`http://127.0.0.1:3098`, `final_step_55.png`; intermediate captures `step_49.png`, `step_51.png`, `step_53_shot_1.png`, `step_55_shot_1.png`).
- **Console Errors:** `0`.

---

### Scenario 5 — Hand Cap 8 Overdraw Burn (**PASS**)
- **Initial Conditions:** Turn 5 before `START SHIFT`: `Hand = 8` (`Dark Roast on the Soundcraft`, `Lost Master Key Fob`, `Assistant Booking Coordinator`, `Sub-Basement Asset Drone`, `Sarah, Cable Wrangler`, `Broadcast 4K Camera Rig`, `Prof. Hendershot (Guest Lecturer)`, `Emergency Coffee Stash (Red Bull Reserve)`), `Deck = 22`, `Discard = 0`, `Player HP = 19/30`.
- **Player Actions:** Clicked `START SHIFT` on Turn 5 with 8 cards already in hand.
- **Expected vs. Actual:** Hand stayed capped at `8` (all 8 existing cards preserved; zero unrelated cards lost or duplicated), `Deck` decremented `22 → 21`, and `Discard` incremented `0 → 1` (overdrawn card burned cleanly).
- **Evidence:** Host-verified pass `98bd79b5-4d69-4021-96d7-b4de06b6f3e2` (`step_30.png`).
- **Console Errors:** `0`.

---

### Scenario 6 — Maximum Two Equipment Attachments (**PASS**)
- **Initial Conditions:** Turn 10 active phase, `Prof. Hendershot (Guest Lecturer)` (`4/1`) on Player Bay 2, `Shift = 10/10`, holding 3 Equipment cards (`Lost Master Key Fob` 1 SH, `Admin Walkie-Talkie (Channel 3)` 2 SH, `High-Gain Shotgun Boom Rig` 3 SH).
- **Player Actions:** Attached `Lost Master Key Fob` (`x1`, `4/3`) → attached `Admin Walkie-Talkie (Channel 3)` (`x2`, `5/5`, `7/10` Shift left) → selected `High-Gain Shotgun Boom Rig` (`3 SH`, affordable with `7/10` Shift) → checked Bay 2 highlight → clicked Bay 2 (`x2`).
- **Expected vs. Actual:** Bay 2 refused `ATTACH HERE` highlight (`hasAttachHereOnBay2: false`). Clicking Bay 2 rejected cleanly with toast `"Action rejected: Could not attach equipment."`, `0` Shift consumed (`7/10` unchanged), `High-Gain Shotgun Boom Rig` remained in hand, and `Prof. Hendershot` remained at `x2` (`5/5`, both attachments intact).
- **Evidence:** Host-verified pass `98bd79b5-4d69-4021-96d7-b4de06b6f3e2` (`step_65.png`, `step_67.png`).
- **Console Errors:** `0`.

---

## 4. Gate 6 — `UNDEAD SPENCER FRONT` Live Deployment (**BLOCKED — Card Absent from Current Live IndexedDB**)

- **Status:** **`BLOCKED`** (not marked `PASS` and not simulated; live IndexedDB was NOT modified per Stage 8 safety rules).
- **Origin & Browser Run:** `http://localhost:3000/` at `1440×900` — host-verified subagent `c59c6e7e-8c50-4c4f-b8c2-f39ca9d96200` (`visited_origins: http://localhost:3000`, `blocked_origins: none`, `latest_screenshot: final_step_20.png`, `ConsoleErrors: 0`).
- **Read-Only Discovery:**
  - The user's current `http://localhost:3000/` IndexedDB archive contains **`79` Historical Card Scans** and **`74` Digital Playable Variations**.
  - Scan `UNDEAD SPENCER FRONT.png` (`839.5 KB`, `2 SIDES · 1 Variation`) is present in `Historical Card Scans (79)`, but its **only** linked playable variation in `Digital Playable Variations (74)`, `Collection`, and `Decks` is **`UNDEAD SPENCER`** (`1` Shift, `Tech · Policy`, `ADMINISTRATIVE DIRECTIVE` — *"Timmy Run: Give all friendly characters +2 Health this turn"*), which is included in the user's active valid deck `Random 1` (`30/30 Valid Roster`).
  - The historical `10`-Shift `9/9` Imported Character `UNDEAD SPENCER FRONT` from the Nov 20 Pass B snapshot no longer exists in the user's current live IndexedDB catalog or saved decks (and the older Nov 20 test decks `Closure Lifecycle Deck 1/2`, `Audit Fresh Deck 1/2`, and `Audit Random Match 1/2` show `9–18` missing archive references from that earlier archive state; `Audit Coverage Match 3` is not present).
- **Compliance:** Per Stage 8 rules, zero IndexedDB records, imported cards, or user saved decks were modified, restored, or created. `UNDEAD SPENCER FRONT` (`10`-Shift `9/9`) remains honestly documented as **`BLOCKED`** in Stage 8 and recorded in `STAGE8_REMAINING_WORK.md`.
