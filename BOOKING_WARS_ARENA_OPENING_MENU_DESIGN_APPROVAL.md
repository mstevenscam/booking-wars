# BOOKING WARS — ARENA OPENING MENU DESIGN APPROVAL

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Document Type:** Binding Creative & Technical Design Approval Record  
**Canonical Location:** `/Users/stevensm/antigravity/Booking-Wars/BOOKING_WARS_ARENA_OPENING_MENU_DESIGN_APPROVAL.md`  
**Date:** November 25, 2026  
**Supersedes:** Section 2 (`UX-00` Opening Main Menu visual concepts, Demo-removal note, and Archive-tab relocation suggestion) of `FUTURE_UX_ADMIN_AND_MAIN_MENU_ROADMAP.md` *(noted here without modifying `FUTURE_UX_ADMIN_AND_MAIN_MENU_ROADMAP.md`)*  
**Implementation Authorization Status:** **`NONE` (READ-ONLY DESIGN APPROVAL RECORD — IMPLEMENTATION IS NOT AUTHORIZED)**

> **AUTHORIZATION NOTICE:** Approval of this design record locks the creative, architectural, and verification specifications for future work **only**. **Implementation authorization has NOT been granted.** Do not modify application source files, stylesheets, assets, or tests, and do not execute Phases M1–M4 until explicit implementation authorization is issued by the Director.

---

## 1. Approved Creative Decisions

### 1.1 Arena Visual Concept — APPROVED: Concept A (The Grand Booking Arena)
**Concept A — The Grand Booking Arena** is approved as the definitive visual foundation for the opening title screen (visual design reference: `/Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/arena_concept_a_grand_booking_arena_1795612557066.jpg`).

**Required Environmental Composition & Props:**
- **Grand Booking Arena Setting:** A colossal circular fantasy-meets-Humber colosseum constructed around an oversized Booking Centre counter serving as the central battlefield stage.
- **Rival Team Entrance Tunnels:** Opposing team arches flanking the arena — cobalt-blue team entrance (boom-mic heraldry) on the left vs. crimson-amber team entrance (camera-tripod heraldry) on the right.
- **Cathedral-Scale Equipment Racks:** Towering multi-tier metal equipment shelves brimming with cinema cameras, lighting kits, coiled XLR cables, Pelican cases, and teetering stacks of booking paperwork.
- **Central Booking Counter & Spotlighted Microphone Pedestal:** Oversized circular wood-and-brass Booking Counter anchored at center-right, topped by a dramatic golden god-ray spotlight illuminating a lone velvet-draped microphone pedestal alongside stacked Pelican road cases.
- **Massive Overhead Brass-and-LED Scoreboard:** Suspended octagonal arena scoreboard tracking exaggerated comedic Booking Centre metrics (e.g., `OVERDUE: 47 VS. BOOKED: 12`, live `SHIFT TIMER`, and rotating deadpan status ticker).
- **Approved Cross-Concept Additions:**
  - **From Concept B:** Engraved brass warning plaque reading **`"LATE RETURNS = EXILE"`**.
  - **Approved Counter Artifact (Replaces Withdrawn Clipboard):** **Golden Clap Slate** — a film-production clapperboard transformed into a prestigious fantasy championship artifact (aged gold/burnished brass construction, recognizable hinged clapper stick with traditional diagonal stripes, dark slate writing surface, subtle championship insignia and restrained production markings), placed on the central Booking Counter near the brass microphone pedestal as a stationary, independent, removable overlay (more visually prominent than the small brass warning plaque, yet subordinate to the PLAY menu action).

**Binding Creative Tone & Polish Bar:**
- **Overall Direction:** *"A serious-looking fantasy game about an absolutely ridiculous Booking Centre war."*
- Fantasy meets Humber College Booking Centre — rendered with commercial fantasy collectible-card game polish, warm lighting, dimensional metal craft, and strong comedic contrast. Never a flat cartoon, generic web application, or college administration dashboard.

### 1.2 HOW TO PLAY — APPROVED: Dedicated Player-Facing Quick Rules Modal (`HowToPlayModal`)
The **`HOW TO PLAY`** main menu entry MUST open a new, dedicated player-facing Quick Rules modal (`HowToPlayModal.tsx`).

**Mandatory Topics Covered Concisely for New Players:**
1. **Game objective and winning conditions** (reducing the opponent's Player Health while protecting your own).
2. **Turn structure and phases** (Shift turns, drawing/resources, playing cards, combat, and ending turn).
3. **Playing and deploying cards** (Characters, Equipment, Incidents, Policies, Shift cost, Booking Queue/bays).
4. **Attacking and defending** (choosing targets, Guard defenders, exhaustion/On Break, direct Supervisor attacks).
5. **Attack, Health, and Player Health** (how combat damage, Health, buffer, and Player Health interact).
6. **Special abilities and effects** (triggered abilities, ongoing effects, keywords, and `UNIQUE` inspect-before-playing cues).
7. **Match completion** (victory/defeat resolution and starting a new match).

**Hard Navigation Rule:** Do **not** route players into the internal engineering `CommandCenterScreen` to learn how to play.

### 1.3 TopNavigation — APPROVED: Subtle Translucent Styling on `MAIN_MENU`
`TopNavigation` remains **visible** on `MAIN_MENU` with an updated dark-iron / translucent glass surface treatment so the full-bleed Booking Arena shows cleanly behind/around it.

**Strict Constraints:**
- Keep `TopNavigation` visible across all screens, including `MAIN_MENU`.
- Apply dark-iron / translucent glass treatment on `MAIN_MENU` without altering core tab layout geometry.
- Preserve **all existing navigation tabs** (`Battlefield`, `Main Menu`, `Deck Builder`, `Card Collection`, `Card Archive`, `Settings`, `Rules & Architecture`).
- **`ARCHIVE` must remain accessible with one click.**
- Preserve the existing **`53px`** height footprint initially (`MainMenuScreen` fits within `calc(100vh - 53px)`).
- Preserve Stage 7 compact responsive labels below `2xl` (preventing right-edge clipping at `≤ 1366px`) and preserve `transition-colors` (never `transition-all`) on navigation links.
- Do **not** unnecessarily modify `App.tsx` routing or shell structure (`h-screen max-h-screen overflow-hidden` and `activeScreen === 'BATTLEFIELD' ? 'overflow-hidden' : 'overflow-y-auto'`).
- Maintain full compatibility with `scroll_fix.test.ts` and existing navigation tests.

---

## 2. Technical Rendering, Performance, Responsive, Accessibility & Reduced-Motion Requirements

### 2.1 Approved 2D Rendering Architecture
- **Composition:** Layered **2D illustrated parallax** (`5` depth plates: far arena dome/racks, rival team tunnels/banners, central Booking Counter/pedestal/Golden Clap Slate/`"LATE RETURNS = EXILE"` plaque, overhead brass-and-LED scoreboard overlay, foreground Pelican silhouettes & volumetric spotlight cone) + **CSS and SVG micro-animations**.
- **Art Assets:** Optimized WebP/PNG environmental plates (target total asset budget `≤ 600–900 KB` across all layers) paired with an immediate dark-slate/cobalt CSS fallback gradient so zero flash of unstyled content occurs on boot.
- **Compositing Budget:** Ambient visual animations (spotlight cone drift, banner pendulum sway, golden dust motes, hover gleam) MUST use GPU-composited `transform` and `opacity` properties only — zero `<canvas>` animation loops.
- **Strict No-3D-on-Menu Boundary:**
  - **NO** Three.js (`three`), `@react-three/fiber`, or `@react-three/drei` imports or chunks on initial `MAIN_MENU` load.
  - **NO** WebGL context creation on the opening menu (eliminating WebGL context contention and GPU fan spin prior to entering 3D Battlefield).
  - Strictly preserves the lazy-loading boundary enforced by `src/ui/archive/tests/overnight_3d_lazy_disposal.test.ts`.

### 2.2 Hidden-Tab Performance & CSS Reduced-Motion Requirements *(Mandatory Clarification 1)*
- **Hidden-Tab Throttling / Suspension (JavaScript Page Visibility API):**
  - `document.hidden` checks MUST be driven by an active **Page Visibility API (`visibilitychange`) event listener** in JavaScript to suspend or throttle JavaScript-driven updates whenever the browser tab is hidden (including the overhead `SHIFT TIMER` interval, rotating scoreboard dispatch ticker, and pointer-parallax listeners).
  - **Important:** CSS rules alone are insufficient to pause or throttle JavaScript timers and state updates; the `visibilitychange` listener + `document.hidden` check is an explicit JS lifecycle requirement.
- **Reduced-Motion Accessibility (Separate CSS Requirement):**
  - `@media (prefers-reduced-motion: reduce)` in `src/index.css` is a separate, independent CSS accessibility requirement that disables ambient spotlight sweeps, banner sway, rising dust motes, parallax displacement, and hover shimmer transitions for motion-sensitive users.
  - Honor the application's existing `foilShimmer` preference (`'vibrant' | 'subtle' | 'off'` in `settingsService.ts`) for logo and button metallic sheen effects.

### 2.3 Desktop Resolution & Keyboard Accessibility
- **Compact Desktop (`1280×720`):** Zero vertical scroll inside `calc(100vh - 53px)`; all 5 primary menu entries, sculpted logo, and central arena focal area fit cleanly above the fold.
- **Standard / Ultrawide (`1920×1080`, `2560×1440`):** `object-cover` parallax composition scales cleanly with safe-zone clamping (`max-w-[1440px]`) so the left-docked command panel stays balanced alongside the central Booking Counter spectacle.
- **Keyboard Navigation:** Full `Tab` / `Arrow` / `Enter` / `Space` traversal with high-contrast `focus-visible` amber rings across all command menu plaques and inside `HowToPlayModal` (including `Escape` to close).

---

## 3. Logo, Title & Navigation Layout Requirements

- **Title Identity:** Sculpted dimensional bronze-and-gold **`BOOKING WARS`** display emblem with curved brushed-steel and cobalt-enamel subtitle ribbon **`THE BATTLE FOR THE BOOKING CENTRE`** anchored in the upper-left archway space.
- **Left-Docked Arena Command Panel (`ArenaCommandMenu.tsx`):** Integrated ornate dark-iron & brushed-brass menu panel (`~280–320px` wide) leaving ~65–70% of the Grand Booking Arena unobstructed, presenting the five primary navigation actions:
  1. **`PLAY`** *(dominant forged warm-amber/gold plaque — opens New Game Launch Modal or surfaces active-match resume controls)*
  2. **`DECK BUILDER`** *(navigates to `DECK_BUILDER`)*
  3. **`COLLECTION`** *(navigates to `COLLECTION`; `ARCHIVE` remains 1-click via `TopNavigation`)*
  4. **`HOW TO PLAY`** *(opens dedicated `HowToPlayModal`)*
  5. **`SETTINGS`** *(navigates to `SETTINGS`)*
- **Contextual Match Status Strip:** When a live match is active (`isMatchActive`), displays a compact brass status strip with turn/Player Health telemetry and `Resume Battlefield Shift`.

---

## 4. Existing Functionality Preservation Requirements

The future implementation MUST preserve 100% of existing application capabilities and navigation contracts:
1. **New Game Launch Modal** (`MainMenuScreen.tsx:405-572` — Saved Roster selection, 6-tier AI Difficulty selection, Battlefield Arena selection).
2. **Existing Roster Validation** (`executeAppLaunchMatch` in `matchBridge.ts` and App-level validation error modal in `App.tsx`).
3. **`Resume Battlefield Shift`** action when a live match is in progress.
4. **Active Match Detection** (`isLiveMatchActive && playerMorale > 0 && opponentMorale > 0` suppression of completed/dead matches).
5. **Demonstration Battlefield Launch** (`Load Demonstration Battlefield (Demo Mode)` / `onLoadDemoBattlefield`).
6. **`Deck Builder` Navigation** (`onNavigate('DECK_BUILDER')`).
7. **`Card Collection` Navigation** (`onNavigate('COLLECTION')`).
8. **One-Click `Card Archive` Access** (`TopNavigation` → `ARCHIVE`).
9. **`Settings` Navigation** (`onNavigate('SETTINGS')`).
10. **Existing Synchronous `App.tsx` Navigation** (`setActiveScreen` state router untouched).

---

## 5. Proposed Components & Affected Files *(Future Scope Only)*

**Proposed New Components (scoped under `src/ui/components/menu/`):**
- `src/ui/components/menu/BookingArenaBackdrop.tsx` — 5-layer 2D parallax plates, spotlight cones, atmospheric dust motes, stationary removable `"LATE RETURNS = EXILE"` brass plaque & Golden Clap Slate overlays, Page Visibility API (`visibilitychange`) throttled scoreboard timer & rotating comedic ticker.
- `src/ui/components/menu/ArenaCommandMenu.tsx` — Sculpted `BOOKING WARS` emblem, 5 ornate menu plaques (`PLAY` dominant, `DECK BUILDER`, `COLLECTION`, `HOW TO PLAY`, `SETTINGS`), active-match status strip, preserved Demo/New Game launch triggers.
- `src/ui/components/menu/HowToPlayModal.tsx` — Concise, illustrated quick-rules modal covering all 7 required topics.

**Existing Files Potentially Touched When Authorized:**
- `src/ui/screens/MainMenuScreen.tsx` *(Primary integration point; preserves modal & callbacks)*
- `src/ui/components/TopNavigation.tsx` *(Subtle translucent dark-iron glass treatment on `MAIN_MENU` only)*
- `src/index.css` *(Menu spotlight/banner/mote keyframes & `prefers-reduced-motion` rules)*

---

## 6. Protected Test Suites & Verification Requirements *(Mandatory Clarification 2)*

### Clarification 2 — Preserve Test-Sensitive Labels & Hooks
Preserve all existing test-sensitive labels, status strings, button texts, and semantic DOM hooks wherever possible so that the **9 protected test suites do not need to be unnecessarily rewritten**. Any change to an asserted string or structural hook is forbidden unless explicitly approved separately.

### All 9 Protected Test Suites
1. **`src/ui/archive/tests/overnight_3d_lazy_disposal.test.ts`** — Enforces zero Three.js / `@react-three/fiber` loading in the initial 2D entry path.
2. **`src/ui/archive/tests/scroll_fix.test.ts`** — Enforces exact `App.tsx` shell classes (`h-screen max-h-screen`, `overflow-hidden`, `activeScreen === 'BATTLEFIELD' ? 'overflow-hidden' : 'overflow-y-auto'`) and `TopNavigation` (`transition-colors`, `'Main Menu'`, `'Deck Builder'`, `'Card Collection'` when `activeScreen: 'MAIN_MENU'`).
3. **`src/ui/archive/tests/stage3e.test.ts`** — Asserts `'Deploy Active Roster to Battlefield'`, `'Resume Battlefield Shift'`, `'Load Demonstration Battlefield'`, `'SINGLE-PLAYER CCG'` / `'MATCH IN PROGRESS'`.
4. **`src/ui/archive/tests/stage4c_2f_stability.test.ts`** — Asserts active vs. inactive/game-over match state strings (`'MATCH IN PROGRESS'`, `'Resume Battlefield Shift'`, `'SINGLE-PLAYER CCG'`, `'Start Match with Active Roster'`).
5. **`src/ui/archive/tests/stage4a_remediation.test.ts`** — Asserts `'Start Match with Active Roster'` and `'Load Demonstration Battlefield (Demo Mode)'`.
6. **`src/ui/archive/tests/e2e_gameplay_flow.test.ts`** — Asserts `'Shift Turn 5'`, `'24/30'`, `'18/30'`, and dead-match suppression of `'MATCH IN PROGRESS'`.
7. **`src/ui/archive/tests/battlefield_themes_and_menu.test.ts`** — Asserts `'BOOKING'`, `'WARS'`, `'OFFICIAL DIGITAL COLLECTIBLE CARD GAME'`, `'Player 1 Health:'`, `'28/30'`, `'19/30'`, and active/inactive match CTA labels.
8. **`src/ui/archive/tests/new_game_configuration.test.ts`** — Asserts `'Start a New Game'`, `'Resume Battlefield Shift'`, and absence of `'Resume Current Shift'`.
9. **`src/ui/archive/tests/matchIntegration.test.ts`** — Asserts `'Deploy Active Roster to Battlefield'` and `'Resume Battlefield Shift'`.

### Future Verification Gate (When Authorized)
- `npx tsc --noEmit` exits with `0` errors.
- 100% pass rate across all 9 protected suites plus new behavioral tests covering `HowToPlayModal`, Page Visibility (`document.hidden` / `visibilitychange`) pause behavior, and active/inactive menu flows.
- `npm run build` succeeds with Three.js strictly split into lazy 3D chunks.
- Live headless/browser verification at `1280×720` and `1920×1080` confirming zero scroll on `MAIN_MENU`, translucent `TopNavigation` (`53px`), zero WebGL context creation on `MAIN_MENU`, `foilShimmer` / `prefers-reduced-motion` compliance, and intact match deployment.

---

## 7. Shared-File Conflicts, Project Separation & Sequencing Restrictions

### Strict Project Separation
This Arena Opening Menu initiative is completely independent of:
- Stage 9 card identity, legacy recovery, and rarity reconciliation.
- Imported card collection preservation (`69` sources / `74` variations).
- Playable Card Frame Redesign (`BOOKING_WARS_PLAYABLE_CARD_FRAME_REDESIGN_PROPOSAL.md`).
- Pure TypeScript game engine (`src/engine/`) and combat mechanics.
- AI deck construction and turn logic (`src/ui/ai/`).
- IndexedDB / `localStorage` schemas and migrations.

### Known Conflicts & Mandatory Serialization Rules
1. **`FUTURE_UX_ADMIN_AND_MAIN_MENU_ROADMAP.md` Conflicts:** This document supersedes `UX-00` visual concepts, Demo button removal, and `Archive` tab removal/relocation from that Nov 23 roadmap. Any future `UX-04` Admin PIN gating must respect 1-click `TopNavigation` access to `ARCHIVE`.
2. **`src/index.css` Serialization Lock (`AGENTS.md` Section 2):** Never run Arena Menu CSS work (`M1`/`M3`) concurrently with the **Playable Card Frame Redesign** or Stage 9 Stage 4 UI work — only one task/owner may edit `src/index.css` at a time.
3. **`MainMenuScreen.tsx` Serialization Lock:** Never run Arena Menu (`M3`) concurrently with **`UX-03` (Configurable Player Names & Character Identities)** in the New Game Launch Modal.

### Recommended Macro Sequence
1. Stage 9 Stages 1–3 (Data Recovery, Narrow Option A Copy Limits, AI) — *zero overlap with Arena Menu*.
2. Arena Opening Menu Phases `M1 → M2 → M3 → M4` (self-contained track).
3. Playable Card Frame Redesign + Stage 9 Stage 4 UI (serialized on `CardView.tsx` and `src/index.css`).
4. Deferred UX work packages (`UX-03` inside the finalized Arena launch modal, `UX-01`, `UX-02`, `UX-04`).

---

## 8. Proposed Implementation Phases (`M1–M4` — NOT AUTHORIZED)

> **STOP GATE — IMPLEMENTATION AUTHORIZATION STATUS: `NONE`.**  
> None of the phases below are authorized to execute. Each phase requires explicit Director authorization and a pre-work `/tmp/` backup before any code or asset is modified.

- **Phase M1 — Art Plate Production & CSS Motion Tokens *(Not Authorized)*:**
  - Export/prepare separated optimized WebP/PNG parallax layers for Concept A (including the stationary removable `"LATE RETURNS = EXILE"` brass plaque and Golden Clap Slate prop overlay, total asset budget `≤ 600–900 KB`).
  - Add GPU-composited spotlight, banner, and dust-mote CSS keyframes plus separate `@media (prefers-reduced-motion: reduce)` guards in `src/index.css` (requires `src/index.css` serialization lock).
- **Phase M2 — Modular Menu & Quick Rules Components *(Not Authorized)*:**
  - Implement `BookingArenaBackdrop.tsx` (with Page Visibility API `visibilitychange` + `document.hidden` throttling/suspension for JS timers and listeners), `ArenaCommandMenu.tsx`, and `HowToPlayModal.tsx` (all 7 required gameplay topics).
- **Phase M3 — `MainMenuScreen.tsx` & `TopNavigation.tsx` Integration *(Not Authorized)*:**
  - Integrate `BookingArenaBackdrop`, `ArenaCommandMenu`, and `HowToPlayModal` into `MainMenuScreen.tsx` while preserving all 10 existing flows and test-sensitive strings/hooks.
  - Restyle `TopNavigation.tsx` on `MAIN_MENU` with dark-iron translucent glass while preserving its `53px` footprint, Stage 7 compact widths, `transition-colors`, and 1-click `ARCHIVE` tab (`App.tsx` untouched).
- **Phase M4 — Comprehensive Verification Gate *(Not Authorized)*:**
  - Run `npx tsc --noEmit`, full test suite (verifying all 9 protected suites pass without unnecessary rewrites), `npm run build` (confirming Three.js stays lazy-loaded), live browser viewport inspection (`1280×720` and `1920×1080`), and Page Visibility / reduced-motion checks, followed by post-work `/tmp/` backup and acceptance report.
