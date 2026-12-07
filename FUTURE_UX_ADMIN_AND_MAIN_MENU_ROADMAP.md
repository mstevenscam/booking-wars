# BOOKING WARS — FUTURE UX, ADMIN ACCESS & MAIN MENU ROADMAP

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Date:** 2026-11-23  
**Status:** **DESIGN DIRECTION APPROVED — IMPLEMENTATION DEFERRED (`Implementation Authorization: NOT GRANTED`)**  
**Scheduling:** Scheduled after Stage 8 completion (`2026-11-23`, `ACCEPTED WITH DOCUMENTED LIMITATIONS`) and after Director design approvals on Stage 9 Official Set 1 (`D1–D11`, `S1–S3`) and UX-00 Main Menu concept selection.

> [!IMPORTANT]
> **NO IMPLEMENTATION CHANGES HAVE BEEN MADE.** Every work package below (`UX-00` through `UX-04`) is documented strictly as approved future design scope awaiting explicit Director implementation authorization.

---

## 1. Work Package Inventory (All 5 Approved Future Work Packages)

| Code | Work Package | Director Decision | Current Status |
| :---: | :--- | :--- | :---: |
| **UX-00** | **Premium Opening Main Menu Redesign** | **NEW DESIGN REQUIRED** (select from proposed concepts below) | **Not Implemented (Design Review)** |
| **UX-01** | **Remove Central Booking Queue Window** | **REMOVE** visual window; preserve 100% of queue mechanics | **Not Implemented (Deferred)** |
| **UX-02** | **Universal Top-Layer Battlefield Card Hover Overlay** | **APPROVED** (all battlefield cards, both sides, portal layer, 2D + 3D) | **Not Implemented (Deferred)** |
| **UX-03** | **Configurable Human & Computer Player Names + Character-Only Identities** | **BOTH PLAYERS CONFIGURABLE** (`CHARACTER` cards only, cosmetic only) | **Not Implemented (Deferred)** |
| **UX-04** | **Admin PIN Protection for Card Import & Creation** | **ADMIN ACCESS REQUIRED** (Director-supplied 4-digit PIN, casual local deterrent) | **Not Implemented (Deferred)** |

---

## 2. UX-00 — Complete Opening Main Menu Redesign

### 2.1 Existing Main Menu & Navigation Functions (Audited in `MainMenuScreen.tsx` & `App.tsx`)

**Must Be Retained in Player-Facing Navigation:**
1. **Start a New Game** (opens New Match setup modal: Saved Roster selection, 6-tier AI Difficulty selection `First Year` → `Thesis Defence`, Battlefield Arena selection `Random / Film Studio / Rental Centre / Christmas Fantasy`, plus future **UX-03** Human & Computer Name + Character Identity selectors).
2. **Resume Current Shift / Quick Start Match** (shown cleanly as *Resume Shift* **only** when a live match is genuinely in progress — fixes current demo-state bleed where Turn 4 `24/30` vs `19/30` mock stats appear before any match starts).
3. **Deck Builder & Saved Rosters** (`DECK_BUILDER` screen).
4. **Card Collection** (`COLLECTION` screen — browsing Official + Imported cards).
5. **Settings** (`SETTINGS` screen).
6. **How to Play / Rules Reference** (player-facing rules & terminology guide, separated from internal developer architecture logs).
7. **Admin / Physical Card Archive** (`ARCHIVE` screen — **gated behind UX-04 Admin PIN** when importing/creating/editing cards).

**Prototype / Developer Controls to Remove from Normal Player Menu:**
- `Load Demonstration Battlefield (Demo Mode)` button (`MainMenuScreen.tsx:275-285`).
- `Reset Demo` button and `[DEMO MODE]` / `V1 Visual` prototype chrome (`TopNavigation.tsx`).
- Phase 1B internal `Command Center` dev dashboard (retain only if tucked behind Admin/Dev mode, not primary player navigation).

---

### 2.2 Main Menu Visual Design Concepts (3 Distinct Proposals for Director Selection)

#### Concept A (RECOMMENDED): **"Broadcast Control Room Sanctuary"** *(Fantasy CCG Prestige × Live Studio Control Room)*
- **Visual Direction:** A rich, atmospheric full-viewport illustration looking across a warm wood-and-brass **Broadcast Production Control Desk** toward an illuminated studio soundstage window. Warm golden volumetric key-lights, glowing amber "ON AIR" Tally beacons, floating holographic shift-tickets, and tactile foil card silhouettes framing the right side of the canvas.
- **Layout & Hierarchy:**
  - **Top-Left / Center-Left Focal Column:** Embossed gold-and-enamel **BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE** crest above a vertical stack of sculpted brass-trimmed CCG action plates:
    1. **`PLAY`** *(Primary hero CTA — opens unified New Match / Resume Shift drawer with UX-03 Player & Opponent Identity cards, Deck, AI Tier, and Arena)*
    2. **`DECKS`** *(Deck Builder & Saved Rosters)*
    3. **`COLLECTION`** *(Card Binder)*
    4. **`HOW TO PLAY`** *(Clean player rules overview)*
    5. **`SETTINGS`** *(Audio, Display, Controls)*
  - **Bottom-Right Subtle Utility Badge:** Small lock icon **`Admin Studio`** (opens UX-04 PIN gate for Card Archive Import & Card Creation — keeps normal players completely clear of admin tools).
  - **Right-Side Living Showcase:** Rotating hero diorama / featured Character card foil showcase (e.g., Dave, Maya, or the player's currently selected identity Character) with subtle parallax lighting and zero cluttered stat tables.
- **Why Recommended:** Immediately feels like a finished, flagship digital CCG (inspired by polished studio-grade card games without copying any proprietary UI), effortlessly scales from `1920×1080` down to `900×700` because the left vertical menu rail never wraps or clips, hides all prototype chrome, and integrates the Admin PIN entry cleanly.
- **Asset / Technical Requirements:** 1 high-resolution atmospheric backdrop illustration (`1920×1080` WebP/JPEG, optional subtle CSS volumetric light drift), custom SVG brass/enamel crest, modular `MainMenuScreen` subcomponents (`MenuHeroBackdrop`, `MenuNavRail`, `NewMatchSetupModal`), zero new npm packages.

#### Concept B: **"Humber Campus Studio Desk Diorama"** *(Top-Down Physical Tabletop Perspective)*
- **Visual Direction:** An angled top-down photograph/illustration of the actual Booking Centre counter desk — physical laminated passes, gaffer tape rolls, a leather-bound "Shift Roster" binder, a studio clapperboard, and a glowing brass "START SHIFT" bell resting on warm sandstone.
- **Layout & Hierarchy:** Interactive diegetic objects on the desk act as menu portals (Clapperboard = *New Game*, Leather Binder = *Collection*, Clipboard = *Deck Builder*, Intercom Panel = *Settings*, Locked Equipment Cage Keybox = *Admin Archive*).
- **Trade-Offs:** Very charming and ultra-authentic to Humber, **but** diegetic hit-targets are harder to keep crisp, accessible, and legible across all 7 viewports (`1024×768` and `900×700`), and require more custom illustrated asset work.

#### Concept C: **"Tactical Showfloor Poster & Playbill Hub"** *(Editorial Broadcast Graphics)*
- **Visual Direction:** Bold dark-slate broadcast-network graphic package (clean diagonal studio light beams, crisp gold/cyan accent rules, large full-bleed card-art banner on top, sleek horizontal 4-card action dock along the bottom).
- **Layout & Hierarchy:** Top 60% showcases featured arena/character art + big `START SHIFT` CTA; bottom 40% holds sleek horizontal navigation cards (`Deck Builder`, `Collection`, `Rules`, `Settings`) with `Admin` lock icon in top corner.
- **Trade-Offs:** Very fast to implement and ultra-clean on widescreen `1920×1080`, **but** feels slightly closer to a modern esports/broadcast dashboard than a warm, tactile fantasy CCG.

---

## 3. UX-01 — Remove Central Booking Queue Window (Summary & Technical Dependency)

- **Decision:** Remove `QueueConveyor` (`BattlefieldScreen.tsx:2357`, evaluate `:1607` in 3D) and its empty-state banner, recovering central 2D battlefield space with zero gap/placeholder while preserving **100%** of Booking Queue engine mechanics (`src/engine/` untouched).
- **Critical Dependency Identified:** `QueueConveyor.tsx` currently contains the **only** UI controls for **(1) `RESERVE`** (sending a selected hand card to the queue) and **(2) clicking enemy queue tickets for `PENDING_QUEUE_TICKET` manual targeting** (`Overdue Equipment Red Notice`). Before UX-01 is implemented, the Director must approve which existing interaction pathway (e.g., a `RESERVE` button on the selected hand card/action bar and a target-selection modal for `PENDING_QUEUE_TICKET`) should handle those two actions without creating an unapproved replacement queue window.

---

## 4. UX-02 — Universal Top-Layer Battlefield Card Hover Overlay

- **Decision:** Hovering over **ANY** battlefield card (human or computer; Character, Equipment, or other battlefield card types) displays complete, untruncated card info in a genuine topmost UI layer (`ReactDOM.createPortal(..., document.body)`) so no parent stacking context or `overflow-hidden` container can clip or obscure it.
- **Information:** Name, type, department/classification, Shift cost, Attack, Health/max Health, Equipment bonuses & attachments, full printed rules text, abilities & descriptions, keywords & explanations, and temporary/modified stats.
- **Behaviour:** Auto-repositioned away from viewport edges across all 7 viewports; strictly information-only (never selects, plays, deploys, targets, spends Shift, or mutates state); smooth card-to-card updates; clean dismissal on leave; 2D default first + equivalent 3D Arena hover support.

---

## 5. UX-03 — Configurable Player Names & Character-Only Identities

- **Decision:** Independently configurable display names and `CHARACTER`-only identities/portraits for **both** human and computer players in New Game setup, sourced from eligible imported and Official `CHARACTER` cards (excluding Equipment, Incidents, Policies), with sensible defaults.
- **Hardcoded Identity Audit:** Primary hardcoded player identity strings live in [`src/ui/archive/matchBridge.ts:543`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/matchBridge.ts#L543) (`'Dave (Lead Technician)'`) and [`matchBridge.ts:551`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/matchBridge.ts#L551) (`'Maya (Equipment Warden)'`), plus `HeroPortrait.tsx`, `BattlefieldScreen.tsx`, `MainMenuScreen.tsx`, and victory/defeat overlays. Card definitions (`dave_maestro`, `maya_warden`) and card lore remain untouched.
- **Strict Separation:** Cosmetic presentation only — zero effect on deck contents, starting Shift/Player Health, stats, abilities, keywords, AI difficulty, or engine rules.

---

## 6. UX-04 — Admin PIN Protection for Card Import & Creation

### 6.1 Complete Inventory of Identified Card Import, Creation & Edit Entry Points
Every UI and service-level path that can import, create, convert, link, or edit cards was audited across `src/`:
1. **Top Navigation `Archive` Tab (`TopNavigation.tsx` → `App.tsx:145` `<CardArchiveScreen />`)**
2. **Main Menu `Archive` Navigation Tile (`MainMenuScreen.tsx` → `onNavigate('ARCHIVE')`)**
3. **`CardArchiveScreen.tsx` Controls:**
   - `Import Cards` buttons (`L382`, `L663` → `<ImportModal />`)
   - `Link Scans` button (`L390` → `<LinkScansModal />`)
   - `Create Playable Card` / convert scan action (`L876` → `<CreatePlayableCardModal />`)
   - `Google Drive Setup` (`L886` → `<GoogleDriveSetupModal />`, also nested in `ImportModal.tsx:1620`)
   - Archive JSON backup restore/import actions
4. **`ArchiveCardDetailModal.tsx:582`:** Calls `archiveStorage.savePlayableCard(updated)` (edits playable card definitions / artwork framing).
5. **`CardInspectorModal.tsx:287`:** Calls `archiveStorage.savePlayableCard(updated)` — **CRITICAL BYPASS PATH** because `CardInspectorModal` is reachable from `CardCollectionScreen`, `DeckBuilderScreen`, and `BattlefieldScreen` without visiting `Archive`! Editing inside `CardInspectorModal` must also be gated by Admin authorization.
6. **Service-Level Mutation Gate (`src/ui/archive/storage.ts`):** `savePlayableCard()` (`L1162`), archive scan import/save, scan linking, and backup bundle import must enforce a central `adminAuthService.assertAuthorized()` guard so unauthorized code paths cannot bypass the PIN modal.

### 6.2 Recommended Session & PIN Handling Lifecycle (No Plaintext Storage, No Logging)
- **Fixed PIN:** Director-supplied 4-digit PIN (never displayed in normal UI, never logged to console/telemetry, never stored in plaintext in `localStorage` or `IndexedDB`, never included in error messages).
- **Recommended Session Lifecycle (Simplest Safe Local Model):**
  - Store authorization **in memory only** (`adminAuthService` singleton state — automatically cleared on page refresh or browser close; never persisted across sessions).
  - Expire authorization automatically on **15 minutes of inactivity** OR via an explicit **`Lock Admin`** button when leaving the Archive/Admin view.
  - Apply lightweight **client-side rate limiting** (e.g., 5 consecutive failed attempts → 30-second cooldown).
- **Card Validation Preserved:** Admin authorization only unlocks the workflow; `cardCompatibilityValidator.validate()` and `validateImportedCard()` remain 100% mandatory for every imported or created card.

### 6.3 Security Architecture Feasibility & Honest Limitations (Local Browser SPA)
- **Current Architecture:** BOOKING WARS is a **100% client-side Vite/React browser application** with **no trusted backend server** (`express` in `package.json` is unused with `0` imports in `src/`).
- **Honest Security Classification:** **Casual administrative access deterrent — NOT cryptographic security.**
  - Because validation runs in the user's browser, a technically knowledgeable user with Browser DevTools or access to local files/bundles can inspect client-side code, brute-force a 4-digit PIN client-side, or mutate IndexedDB directly.
  - Hashing a 4-digit PIN (10,000 combinations) in client-side JS prevents casual plaintext discovery in source/storage, but does **not** make it tamper-proof.
  - Per Section 6.6, **no server, cloud auth, or new infrastructure** is proposed or introduced without separate Director approval.

---

## 7. Future Implementation Sequence & Acceptance Criteria (When Authorized)

1. **Work Package 1 — Main Menu Design Approval (`UX-00`):** Director selects Concept A (recommended), B, or C; finalize visual mockup & functional layout.
2. **Work Package 2 — Admin Access Control (`UX-04`):** Implement `adminAuthService` + PIN modal + guard all 6 UI/service entry points (including `CardInspectorModal.tsx:287`), verify validation remains mandatory.
3. **Work Package 3 — Battlefield Cleanup (`UX-01`):** Remove central Booking Queue window using Director-approved `RESERVE` / `PENDING_QUEUE_TICKET` pathways; verify 100% queue mechanics preserved.
4. **Work Package 4 — Universal Card Hover Overlay (`UX-02`):** Implement portal-based topmost hover overlay in 2D + equivalent 3D hover inspection; verify all card types, edge repositioning, zero gameplay side effects.
5. **Work Package 5 — Player Identity Configuration (`UX-03`):** Add Human & Computer display names + `CHARACTER`-only portrait selectors in New Game setup; replace hardcoded Dave/Maya player identity strings; verify zero gameplay impact.
6. **Work Package 6 — Integration & Release Acceptance:** Full automated test suite, `npx tsc --noEmit`, `npm run build`, and live real-pointer browser verification across all 7 viewports (`1920×1080`, `1440×900`, `1366×768`, `1280×800`, `1280×720`, `1024×768`, `900×700`).

---

## 8. Outstanding Director Decisions Required Before Implementation

1. **UX-00 Concept Selection:** Approve **Concept A ("Broadcast Control Room Sanctuary" — Recommended)**, Concept B, or Concept C (or specify revisions).
2. **UX-01 Queue Interaction Pathways:** Confirm where **`RESERVE`** and **`PENDING_QUEUE_TICKET`** manual targeting should live once the central `QueueConveyor` window is removed.
3. **UX-04 Session Lifecycle Confirmation:** Approve the recommended **in-memory-only session + 15-minute inactivity timeout + Lock Admin button + 5-attempt cooldown** model (or request immediate lock upon leaving Archive).
