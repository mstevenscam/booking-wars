# BOOKING WARS — STAGE 9 REMAINING WORK & APPROVED FUTURE UX IMPLEMENTATION ROADMAP

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Date:** 2026-11-23  
**Status:** **DESIGN DECISIONS APPROVED — IMPLEMENTATION DEFERRED (`0` Code / UI / Engine Changes Made)**  
**Scheduling Dependency:** Scheduled **after** Stage 8 completion (completed `2026-11-23` as `ACCEPTED WITH DOCUMENTED LIMITATIONS`) and **after** explicit Director approvals on Stage 9 Official Set 1 (`D1–D11`, `S1–S3`) and explicit future implementation authorization.

---

## 1. Approved Future UX Implementation Scope (NOT YET IMPLEMENTED)

The Director has approved the following five UX requirements for a dedicated future UX implementation stage. **None of these features are implemented yet.**

### UX-01 — Remove the Central Booking Queue Window (`Director Decision: REMOVE`)
- **Required Behaviour:**
  - Remove the large central Booking Queue visual container (`QueueConveyor` at `BattlefieldScreen.tsx:2357` in 2D and evaluate `BattlefieldScreen.tsx:1607` in 3D), its empty-state banner, and decorative presentation.
  - Recover the central battlefield space without leaving an empty placeholder or gap.
- **Critical Gameplay Preservation:**
  - Preserve **100%** of Booking Queue engine rules and mechanics: reservation creation, `RESERVE` actions, reservation ownership, arrival timing, queue processing, equipment deployment through the queue, and all queue costs/restrictions/interactions.
  - Do **not** invent a replacement queue interface without explicit Director approval.
- **Technical Dependency Flagged (Must Resolve Before Coding UX-01):**
  - Currently, `QueueConveyor.tsx` (`BattlefieldScreen.tsx:2357`) hosts **two active player interaction pathways**:
    1. The **`RESERVE`** action trigger for reserving a selected hand card into the Booking Queue.
    2. **`PENDING_QUEUE_TICKET` manual target clicking** (used by `Overdue Equipment Red Notice` and any future queue-targeting card) plus ticket countdown visibility.
  - Before removing `QueueConveyor.tsx`, the Director must confirm which existing UI pathway (e.g., an action control on the selected card / action bar for `RESERVE`, and a modal/target picker for `PENDING_QUEUE_TICKET`) should carry those two interactions without introducing an unapproved replacement queue panel.
  - Existing substring/component tests referencing `QueueConveyor` (`final_audit_repairs.test.ts`, etc.) will also need synchronized test updates when UX-01 is authorized.

### UX-02 — Universal Topmost Battlefield Card-Hover Information Overlay (`Director Decision: APPROVED`)
- **Required Behaviour:**
  - Hovering over **ANY** battlefield card — human-player cards, computer-player cards, Characters, Equipment, and any other card types displayed on the battlefield — brings complete, untruncated card information into a **genuine topmost UI layer**.
  - Must display: card name, card type, department/classification, Shift cost, Attack, Health & max Health, Equipment bonuses & attachments, complete printed rules text, abilities & descriptions, keywords & explanations, and temporary/modified stats.
  - **Layering:** Must render via a portal (`ReactDOM.createPortal(..., document.body)`) or equivalent root-level stacking architecture so it can **never** be obscured by battlefield cards, bays, player panels, hero displays, decorative objects, hand fan, or other overlays (local `z-index` alone is insufficient due to parent stacking contexts / `overflow-hidden`).
  - **Positioning & Responsiveness:** Auto-positioned to avoid screen-edge clipping and avoid unnecessarily covering the hovered card or critical controls across all 7 supported viewports (`1920×1080` through `900×700`).
  - **Interaction Purity:** Hover is **strictly information-only** — must never select, play, deploy, start targeting, consume Shift, trigger abilities, or mutate game state. Moving pointer between cards updates smoothly; leaving dismisses cleanly.
  - **2D First, 3D Parity:** Implement and verify in the default 2D battlefield first; provide equivalent hover inspection in the optional 3D Arena (`Battlefield3DCanvas`) without removing or disabling 3D.

### UX-03 — Configurable Human and Computer Player Display Names (`Director Decision: BOTH PLAYERS CONFIGURABLE`)
- **Required Behaviour:**
  - Add player display-name configuration for **both** the human player and computer opponent in the New Game setup experience (`MainMenuScreen.tsx` New Match modal), with sensible defaults so a player can launch immediately without editing.
  - Display configured names consistently across player identity/hero panels (`HeroPortrait.tsx`), battlefield HUD, turn/action messages, match results, and victory/defeat screens.
  - Replace hardcoded player-identity presentation (`src/ui/archive/matchBridge.ts:543` `'Dave (Lead Technician)'` and `:551` `'Maya (Equipment Warden)'`, plus mock/menu identity strings) with configured identity state.
  - **Strict Boundary:** Do **not** alter occurrences of Dave or Maya inside card definitions (`dave_maestro`, `maya_warden`), card descriptions, card artwork, or historical lore.

### UX-04 — Character-Only Player Identity Selection (`Director Decision: CHARACTER CARDS ONLY`)
- **Required Behaviour:**
  - Allow both human and computer players to independently select a **Character identity** (and portrait) from eligible `CHARACTER` cards in the available collection (including both eligible imported and Official `CHARACTER` cards; never Equipment, Incidents, or Policies).
  - Display selected Character portraits during New Game setup and preserve existing AI difficulty selection independently.
  - Must integrate cleanly with the collection architecture, including the verified `64` live playable imported cards (`STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md`) and the future `64 Imported + 36 Official Set 1 = 100` card pool.

### UX-05 — Strict Identity / Gameplay Separation (`Director Decision: COSMETIC PRESENTATION ONLY`)
- **Required Behaviour:**
  - Selecting a Character identity is **presentation-only** and must **never** alter the player's deck, add the character to the deck, change starting Shift/Player Health/stats, grant abilities/keywords, alter AI difficulty, change card eligibility, or touch `src/engine/` rules.

---

## 2. Planned Implementation Sequence (When Later Authorized)

1. **Work Package 1 — Battlefield Cleanup (`UX-01`):** Remove central Booking Queue window (after Director confirms interaction pathway for `RESERVE` and `PENDING_QUEUE_TICKET`), verify 100% queue mechanic preservation.
2. **Work Package 2 — Universal Card Inspection (`UX-02`):** Implement modular portal-based topmost hover overlay in 2D (and equivalent 3D hover inspection), verify all card types and all 7 viewports.
3. **Work Package 3 — Player Identity Customization (`UX-03`, `UX-04`, `UX-05`):** Add human & computer name + `CHARACTER`-only portrait selection in New Game setup, replace hardcoded Dave/Maya player-identity presentation, verify zero gameplay coupling.
4. **Work Package 4 — Integration & Acceptance:** Combined regression across targeted tests, full automated suite, `npx tsc --noEmit`, `npm run build`, 7-viewport real-pointer browser checks (`1920×1080`, `1440×900`, `1366×768`, `1280×800`, `1280×720`, `1024×768`, `900×700`), and evidence-based acceptance report.

---

## 3. Architectural Safeguards & Required Acceptance Tests (Future Gate)

- **Safeguards:** Pure TypeScript `src/engine/` untouched; modular UI components preferred (avoid bloating `BattlefieldScreen.tsx`); no card/ability/keyword/balance/audio/artwork changes; no unnecessary IndexedDB/`localStorage` schema breaks; 2D default & optional 3D Arena both preserved; zero Git/GitHub operations.
- **Required Verification When Authorized:**
  - **Booking Queue:** Central window removed; `RESERVE`, reservation ownership, timing, equipment arrival, and queue rules all work.
  - **Hover Overlay:** Human & computer Characters, Equipment, and other battlefield cards show full untruncated text in topmost unclipped layer; edge repositioning; smooth card-to-card updates; clean dismissal; zero gameplay side effects from hover; existing click/targeting preserved.
  - **Player Identities:** Custom names & Character portraits for both human and computer (imported + official `CHARACTER`s), sensible defaults, consistent display through match & victory/defeat, AI difficulty independent, zero gameplay effect.
  - **Responsive & Full Regression:** Real-pointer tests at all 7 viewports + full test suite + `npx tsc --noEmit` + `npm run build` + live browser matches.

---

## 4. Related Stage 9 & Stage 8 Backlog Cross-References

- **Stage 9 Official Set 1 Design & Unresolved Decisions (`D1–D11`, `S1–S3`):** [STAGE9_OFFICIAL_SET_1_DESIGN_MASTER_PLAN.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE9_OFFICIAL_SET_1_DESIGN_MASTER_PLAN.md), [STAGE9_OFFICIAL_SET_1_CORRECTED_PROPOSAL.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE9_OFFICIAL_SET_1_CORRECTED_PROPOSAL.md), [STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md), and [STAGE9_INDEPENDENT_OFFICIAL_SET_1_ACCEPTANCE_REVIEW.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE9_INDEPENDENT_OFFICIAL_SET_1_ACCEPTANCE_REVIEW.md).
- **Stage 8 Remaining Work & Parallel Sub-Agent Future Backlog:** [STAGE8_REMAINING_WORK.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE8_REMAINING_WORK.md).
