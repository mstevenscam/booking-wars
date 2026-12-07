# BOOKING WARS — STAGE 8 GATE 3 OFFICIAL CARD ARTWORK & REGISTRY REPORT (`STAGE8_ARTWORK_RECOVERY_REPORT.md`)

**Project:** BOOKING WARS: The Battle for the Booking Centre  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Verified At:** `2026-11-23T19:04:23Z`  
**Overall Gate 3 Verdict:** **PARTIALLY COMPLETED / 10 MISSING SOURCE FILES DOCUMENTED BLOCKED** *(All 7 registry `templateId` compatibility aliases repaired cleanly; all 12 existing on-disk `.jpg` files load live in Collection; 10 original source `.jpg`s do not exist in project files or any backup in `/tmp/booking_wars_*` and are marked `BLOCKED` without synthetic image generation.)*

---

## 1. SOURCE FILE SEARCH & REGISTRY REPAIRS APPLIED

- **Exhaustive Backup & Workspace Search:** Searched `/Users/stevensm/antigravity/Booking-Wars/` and all `/tmp/booking_wars_*` backups for `.jpg`, `.jpeg`, `.png`, `.webp`, and `.psd` files. Confirmed that **only 12 official `.jpg` files** exist in [`public/assets/cards/art/`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/). None of the 10 missing source filenames exist anywhere in the repo or historical backups.
- **Registry Compatibility Aliases Added ([`src/ui/archive/cardArtworkRegistry.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L32-L89)):**
  - `'broadcast_camera'` -> `'/assets/cards/art/broadcast_4k_rig.jpg'` *(unblocked live `.jpg` load)*
  - `'admin_walkie_talkie'` -> `'/assets/cards/art/walkie_talkie.jpg'` *(unblocked live `.jpg` load)*
  - `'coffee_spill'` -> `'/assets/cards/art/dark_roast_soundcraft.jpg'` *(unblocked live `.jpg` load)*
  - `'c_stand_forest'` -> `'/assets/cards/art/century_stands.jpg'` *(unblocked live `.jpg` load)*
  - `'asset_tag_drone'` -> `'/assets/cards/art/asset_drone.jpg'` *(alias aligned; `.jpg` missing/BLOCKED on disk -> intentional fallback)*
  - `'double_booked_studio'` -> `'/assets/cards/art/double_booked_4b.jpg'` *(alias aligned; `.jpg` missing/BLOCKED on disk -> intentional fallback)*
  - `'red_bull_stash'` -> `'/assets/cards/art/emergency_coffee_stash.jpg'` *(alias aligned; `.jpg` missing/BLOCKED on disk -> intentional fallback)*
- **Board Tile Fallback Fix ([`src/ui/components/BoardMinionTile.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/BoardMinionTile.tsx#L63-L74)):** Added `imageError` state + `onError={() => setImageError(true)}` matching `CardView.tsx`, so deployed board cards lacking on-disk `.jpg` files render procedural `<CardArtFallback />` instead of broken `<img>` alt-text.
- **Canonical Card IDs & Mechanics Preserved:** Zero canonical IDs or card rules were changed.
- **Automated Verification (`stage8_starter_deck_artwork.test.ts`):** Targeted artwork/card tests **32 / 32 PASS** (`14` suites); Full Suite **1,136 / 1,136 PASS** (`372` suites); `npx tsc --noEmit` **0 errors**.

---

## 2. ALL 22 OFFICIAL CARD ARTWORK VERIFICATION TABLE

Live DOM verification executed by browser verifier `5cc36d8e-5958-4fd8-9218-605857499395` on `http://127.0.0.1:3098/` -> **Collection** (`1440×900`, `0` console errors, `0` HTTP >= 400 errors; host screenshot [`final_step_13.png`](file:///Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/browser_evidence/5cc36d8e-5958-4fd8-9218-605857499395/final_step_13.png)).

| # | Card Name | Canonical `id` | `templateId` | Registry Alias Status | Resolved Path | On Disk? | Live Browser Load Result | Intentional Fallback / Gate Status |
| :---: | :--- | :--- | :--- | :--- | :--- | :---: | :--- | :--- |
| 1 | **Dave, Patch Bay Maestro** | `bw-c-001` | `dave_maestro` | Matched | `/assets/cards/art/dave_maestro.jpg` | **Yes** (`972,466 B`) | `hasImg: true`, HTTP 200 `image/jpeg`, `184×102` | **PASS** (None) |
| 2 | **Sarah, Cable Wrangler** | `bw-c-002` | `sarah_cable` | Matched | `/assets/cards/art/sarah_cable.jpg` | **Yes** (`913,374 B`) | `hasImg: true`, HTTP 200 `image/jpeg`, `186×102` | **PASS** (None) |
| 3 | **Broadcast 4K Camera Rig** | `bw-c-003` | `broadcast_camera` | **Repaired Alias Added** | `/assets/cards/art/broadcast_4k_rig.jpg` | **Yes** (`841,504 B`) | `hasImg: true`, HTTP 200 `image/jpeg`, `186×102` | **PASS** (Previously broke on `templateId`) |
| 4 | **Marcus, Audio Wizard** | `bw-c-004` | `marcus_audio` | Matched | `/assets/cards/art/marcus_audio.jpg` | **Yes** (`861,291 B`) | `hasImg: true`, HTTP 200 `image/jpeg`, `186×102` | **PASS** (None) |
| 5 | **Projector Bulb Catastrophe** | `bw-c-005` | `bulb_catastrophe` | Matched | `/assets/cards/art/projector_bulb_catastrophe.jpg` | **Yes** (`887,942 B`) | `hasImg: true`, HTTP 200 `image/jpeg`, `186×102` | **PASS** (None) |
| 6 | **Industrial Gaffer Tape** | `bw-c-006` | `gaffer_tape` | Matched | `/assets/cards/art/industrial_gaffer_tape.jpg` | **Yes** (`756,382 B`) | `hasImg: true`, HTTP 200 `image/jpeg`, `186×102` | **PASS** (None) |
| 7 | **Emergency Equipment Override** | `bw-c-007` | `emergency_override` | Matched | `/assets/cards/art/emergency_override.jpg` | **Yes** (`828,825 B`) | `hasImg: true`, HTTP 200 `image/jpeg`, `186×102` | **PASS** (None) |
| 8 | **Freelance Studio Grip** | `bw-c-008` | `freelance_grip` | Matched | `/assets/cards/art/freelance_grip.jpg` | **No** | `hasImg: false`, `hasFallbackSvg: true` | **BLOCKED (missing source `.jpg`)** — clean SVG fallback |
| 9 | **Maya, Equipment Warden** | `bw-c-009` | `maya_warden` | Matched | `/assets/cards/art/maya_warden.jpg` | **Yes** (`842,646 B`) | `hasImg: true`, HTTP 200 `image/jpeg`, `184×102` | **PASS** (None) |
| 10 | **First-Year Audit Intern** | `bw-c-010` | `audit_intern` | Matched | `/assets/cards/art/audit_intern.jpg` | **No** | `hasImg: false`, `hasFallbackSvg: true` | **BLOCKED (missing source `.jpg`)** — clean SVG fallback |
| 11 | **Prof. Hendershot (Guest Lecturer)** | `bw-c-011` | `prof_hendershot` | Matched | `/assets/cards/art/prof_hendershot.jpg` | **No** | `hasImg: false`, `hasFallbackSvg: true` | **BLOCKED (missing source `.jpg`)** — clean SVG fallback |
| 12 | **Senior Archivist Eleanor** | `bw-c-012` | `senior_archivist` | Matched | `/assets/cards/art/senior_archivist.jpg` | **No** | `hasImg: false`, `hasFallbackSvg: true` | **BLOCKED (missing source `.jpg`)** — clean SVG fallback |
| 13 | **Sub-Basement Asset Drone** | `bw-c-013` | `asset_tag_drone` | **Repaired Alias Added** | `/assets/cards/art/asset_drone.jpg` | **No** | `hasImg: false`, `hasFallbackSvg: true` | **BLOCKED (missing source `.jpg`)** — alias mapped; SVG fallback |
| 14 | **Dark Roast on the Soundcraft** | `bw-c-014` | `coffee_spill` | **Repaired Alias Added** | `/assets/cards/art/dark_roast_soundcraft.jpg` | **Yes** (`1,015,710 B`) | `hasImg: true`, HTTP 200 `image/jpeg`, `186×102` | **PASS** (Previously broke on `templateId`) |
| 15 | **Forest of Century Stands** | `bw-c-015` | `c_stand_forest` | **Repaired Alias Added** | `/assets/cards/art/century_stands.jpg` | **Yes** (`896,825 B`) | `hasImg: true`, HTTP 200 `image/jpeg`, `186×102` | **PASS** (Previously broke on `templateId`) |
| 16 | **Admin Walkie-Talkie (Channel 3)** | `bw-c-016` | `admin_walkie_talkie` | **Repaired Alias Added** | `/assets/cards/art/walkie_talkie.jpg` | **Yes** (`771,078 B`) | `hasImg: true`, HTTP 200 `image/jpeg`, `186×102` | **PASS** (Previously broke on `templateId`) |
| 17 | **Double-Booked Studio 4B** | `bw-c-017` | `double_booked_studio` | **Repaired Alias Added** | `/assets/cards/art/double_booked_4b.jpg` | **No** | `hasImg: false`, `hasFallbackSvg: true` | **BLOCKED (missing source `.jpg`)** — alias mapped; SVG fallback |
| 18 | **Overdue Equipment Red Notice** | `bw-c-018` | `overdue_red_notice` | Matched | `/assets/cards/art/overdue_red_notice.jpg` | **Yes** (`783,689 B`) | `hasImg: true`, HTTP 200 `image/jpeg`, `186×102` | **PASS** (None) |
| 19 | **Assistant Booking Coordinator** | `bw-c-019` | `assistant_booking_coord` | Matched | `/assets/cards/art/assistant_booking_coord.jpg` | **No** | `hasImg: false`, `hasFallbackSvg: true` | **BLOCKED (missing source `.jpg`)** — clean SVG fallback |
| 20 | **High-Gain Shotgun Boom Rig** | `bw-c-020` | `shotgun_boom_rig` | Matched | `/assets/cards/art/shotgun_boom_rig.jpg` | **No** | `hasImg: false`, `hasFallbackSvg: true` | **BLOCKED (missing source `.jpg`)** — clean SVG fallback |
| 21 | **Lost Master Key Fob** | `bw-c-021` | `lost_key_fob` | Matched | `/assets/cards/art/lost_key_fob.jpg` | **No** | `hasImg: false`, `hasFallbackSvg: true` | **BLOCKED (missing source `.jpg`)** — clean SVG fallback |
| 22 | **Emergency Coffee Stash (Red Bull Reserve)** | `bw-c-022` | `red_bull_stash` | **Repaired Alias Added** | `/assets/cards/art/emergency_coffee_stash.jpg` | **No** | `hasImg: false`, `hasFallbackSvg: true` | **BLOCKED (missing source `.jpg`)** — alias mapped; SVG fallback |

---

## 3. SUMMARY TALLY & USER DECISION REQUIRED FOR MISSING ART

- **Registry Key & Alias Resolution:** **22 / 22 PASS** (all 7 mismatches fixed).
- **Physical Artwork Loaded Live in Browser:** **12 / 22 PASS** (`8` previously resolving + **`4` newly fixed via alias repair**).
- **Missing Original Source Artwork (Intentional SVG Fallback Preserved):** **10 / 22 BLOCKED** — `freelance_grip.jpg`, `audit_intern.jpg`, `prof_hendershot.jpg`, `senior_archivist.jpg`, `asset_drone.jpg`, `assistant_booking_coord.jpg`, `shotgun_boom_rig.jpg`, `lost_key_fob.jpg`, `double_booked_4b.jpg`, `emergency_coffee_stash.jpg`. Supplying original `.jpg` assets for these 10 cards (or generating/commissioning new illustrations under explicit authorization) is deferred for project owner decision in a later milestone.
