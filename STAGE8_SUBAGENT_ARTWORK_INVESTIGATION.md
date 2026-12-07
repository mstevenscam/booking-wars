# BOOKING WARS — STAGE 8 SUBAGENT INVESTIGATION REPORT
## Assignment A: Original Card Artwork Recovery Investigation (`STAGE8_SUBAGENT_ARTWORK_INVESTIGATION.md`)

**Agent:** `@inv-artwork` (Independent Read-Only Artwork & Historical Asset Recovery Specialist)  
**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Date:** 2026-11-23  
**Access Mode:** STRICTLY READ-ONLY (`0` existing project files, artwork binaries, backups, configs, or reports modified)  

---

## 1. Investigation Scope

This read-only investigation audits the existence, provenance, recoverability, and runtime resolution of the **10 missing official built-in card artwork files** registered in [`src/ui/archive/cardArtworkRegistry.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L25-L89) and referenced by `CARD_LIBRARY` in [`src/ui/mock_controller.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L13-L439):

1. `freelance_grip.jpg` (`bw-c-008` / `freelance_grip` — *Freelance Studio Grip*)
2. `audit_intern.jpg` (`bw-c-010` / `audit_intern` — *First-Year Audit Intern*)
3. `prof_hendershot.jpg` (`bw-c-011` / `prof_hendershot` — *Prof. Hendershot (Guest Lecturer)*)
4. `senior_archivist.jpg` (`bw-c-012` / `senior_archivist` — *Senior Archivist Eleanor*)
5. `asset_drone.jpg` (`bw-c-013` / `asset_tag_drone` — *Sub-Basement Asset Drone*)
6. `assistant_booking_coord.jpg` (`bw-c-019` / `assistant_booking_coord` — *Assistant Booking Coordinator*)
7. `shotgun_boom_rig.jpg` (`bw-c-020` / `shotgun_boom_rig` — *High-Gain Shotgun Boom Rig*)
8. `lost_key_fob.jpg` (`bw-c-021` / `lost_key_fob` — *Lost Master Key Fob*)
9. `double_booked_4b.jpg` (`bw-c-017` / `double_booked_studio` — *Double-Booked Studio 4B*)
10. `emergency_coffee_stash.jpg` (`bw-c-022` / `red_bull_stash` — *Emergency Coffee Stash (Red Bull Reserve)*)

In addition, this report inventories and verifies the **12 existing official `.jpg` files** in [`public/assets/cards/art/`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/) (measuring exact byte sizes, JPEG headers, pixel dimensions, and SHA-256 digests) and traces how the 2D and 3D UI presentation layers handle missing official `.jpg` assets at runtime.

---

## 2. Files and Directories Inspected

### A. Workspace Asset & Build Directories
- [`/Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/) (`12` `.jpg` files)
- [`/Users/stevensm/antigravity/Booking-Wars/public/assets/cards/frames/`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/cards/frames/) (`0` files)
- [`/Users/stevensm/antigravity/Booking-Wars/public/assets/board/`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/board/) (`0` files)
- [`/Users/stevensm/antigravity/Booking-Wars/public/assets/icons/`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/icons/) (`0` files)
- [`/Users/stevensm/antigravity/Booking-Wars/dist/assets/cards/art/`](file:///Users/stevensm/antigravity/Booking-Wars/dist/assets/cards/art/) (`12` `.jpg` files copied from `public/` during Vite build)

### B. Source Code & Test Suites Inspected Read-Only
- [`src/ui/archive/cardArtworkRegistry.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L1-L110) (`OFFICIAL_CARD_ARTWORK`, `resolveCardArtwork`)
- [`src/ui/mock_controller.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L13-L439) (`CARD_LIBRARY` definitions for `bw-c-001` through `bw-c-022`)
- [`src/ui/archive/cardBridge.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardBridge.ts#L215-L260) (`convertPlayableToGameViewCard`, `cloneGameViewCard` at lines `525-534`)
- [`src/ui/archive/matchBridge.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/matchBridge.ts#L431-L455) (equipment item `resolveCardArtwork` lookup)
- [`src/ui/components/CardView.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardView.tsx#L112-L324) (2D card artwork rendering, `imageError` state, `<CardArtFallback />` + Lucide icon fallback)
- [`src/ui/components/BoardMinionTile.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/BoardMinionTile.tsx#L63-L190) (2D battlefield minion oval portrait, `imageError` state, `<CardArtFallback size="board" />`)
- [`src/ui/components/CardArtFallback.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardArtFallback.tsx#L1-L258) (procedural SVG studio illustration generator)
- [`src/ui/components/CardInspectorModal.tsx`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardInspectorModal.tsx#L85-L92) (renders `<CardView size="large" />`)
- [`src/ui/components/battlefield3d/utils/cardTextureGenerator.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/utils/cardTextureGenerator.ts#L59-L414) (`getMinionCanvasTexture`, `getEquipmentCanvasTexture`, `imageElementCache` async `Image` loading and procedural canvas fallback)
- [`src/ui/archive/tests/stage8_starter_deck_artwork.test.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/tests/stage8_starter_deck_artwork.test.ts#L270-L365) (Stage 8 Gate 3 automated artwork & alias verification tests)
- [`src/ui/archive/tests/stage_v1_visual_overhaul.test.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/tests/stage_v1_visual_overhaul.test.ts#L72-L120)

### C. Historical Backups in `/tmp/` Inspected Read-Only
Inspected all **69** backup directories matching `/tmp/booking_wars_*` and `/tmp/bw_*` (spanning November 17 through November 23, 2026), including:
- `/tmp/booking_wars_overnight_post_backup` (Nov 17)
- `/tmp/booking_wars_stage_t_pre_backup` & `/tmp/booking_wars_swarm_abc_revised_baseline` (Nov 18)
- `/tmp/booking_wars_gate1_planning_backup` through `/tmp/booking_wars_gate4b6_post_backup` (Nov 19–20)
- `/tmp/booking_wars_helping_hand_pre_backup` & `post_backup` (Nov 19)
- `/tmp/booking_wars_rules_recon_pre_backup` & `post_backup` (Nov 19)
- `/tmp/booking_wars_overnight_final_backup` (Nov 20)
- `/tmp/booking_wars_audit_pre_repair_backup` & `post_repair_backup` (Nov 20)
- `/tmp/booking_wars_closure_pre_repair_backup` & `post_repair_backup` (Nov 20)
- `/tmp/booking_wars_stage7_gate2_pre_backup`, `stage7_gate3_post_backup`, `stage7_final_post_backup` (Nov 20)
- `/tmp/booking_wars_final_acceptance_audit_pre_backup_20261120_143731` & `final_audit_repair_pre_backup_20261120_151351` (Nov 20)
- `/tmp/booking_wars_master_visual_overhaul_v1_pre_backup` & `post_backup` (Nov 22)
- `/tmp/booking_wars_stage8_pre_backup` & `/tmp/booking_wars_stage8_gate1_post_backup` (Nov 23)

### D. Project Documentation & Stage Reports Inspected Read-Only
- [`MULTI_AGENT_ENGINEERING_PROTOCOL.md`](file:///Users/stevensm/antigravity/Booking-Wars/MULTI_AGENT_ENGINEERING_PROTOCOL.md)
- [`DEVELOPMENT_CHANGELOG.md`](file:///Users/stevensm/antigravity/Booking-Wars/DEVELOPMENT_CHANGELOG.md)
- [`STAGE_4C_2C_R_AND_4C_2D_OVERNIGHT_REPORT.md`](file:///Users/stevensm/antigravity/Booking-Wars/STAGE_4C_2C_R_AND_4C_2D_OVERNIGHT_REPORT.md#L160-L185)
- [`STAGE_7_CARD_MECHANICS_AUDIT.md`](file:///Users/stevensm/antigravity/Booking-Wars/STAGE_7_CARD_MECHANICS_AUDIT.md#L180-L202)
- [`STAGE_7_GATE_1_DIAGNOSIS_AND_RECOMMENDATION.md`](file:///Users/stevensm/antigravity/Booking-Wars/STAGE_7_GATE_1_DIAGNOSIS_AND_RECOMMENDATION.md#L180-L202)
- [`STAGE_7_FINAL_IMPLEMENTATION_REPORT.md`](file:///Users/stevensm/antigravity/Booking-Wars/STAGE_7_FINAL_IMPLEMENTATION_REPORT.md)
- [`STAGE8_BASELINE.md`](file:///Users/stevensm/antigravity/Booking-Wars/STAGE8_BASELINE.md#L80-L93)
- [`STAGE8_ARTWORK_RECOVERY_REPORT.md`](file:///Users/stevensm/antigravity/Booking-Wars/STAGE8_ARTWORK_RECOVERY_REPORT.md#L1-L62)

---

## 3. Methods Used

All investigation steps were executed strictly read-only using `read_file` and non-mutating shell inspection commands via `run_command`:

1. **Workspace & Backup Tree Enumeration:**
   - `find /Users/stevensm/antigravity/Booking-Wars -maxdepth 4 -not -path '*/node_modules*' -not -path '*/.git*'`
   - `ls -la /tmp/`
   - `ls -la /Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art /Users/stevensm/antigravity/Booking-Wars/public/assets/cards/frames /Users/stevensm/antigravity/Booking-Wars/public/assets/board /Users/stevensm/antigravity/Booking-Wars/public/assets/icons`
2. **Exhaustive Multi-Extension Image Search Across Workspace and All `/tmp` Backups:**
   - `find /Users/stevensm/antigravity/Booking-Wars /tmp/booking_wars_* /tmp/bw_* -type f \( -iname "*.jpg" -o -iname "*.jpeg" -o -iname "*.png" -o -iname "*.webp" -o -iname "*.psd" -o -iname "*.svg" \) -not -path '*/node_modules*' 2>/dev/null | sort -u`
   - `find /Users/stevensm/antigravity/Booking-Wars /tmp/booking_wars_* /tmp/bw_* -type f \( -iname "*.jpg" -o -iname "*.jpeg" -o -iname "*.png" -o -iname "*.webp" -o -iname "*.psd" -o -iname "*.svg" \) -not -path '*/node_modules*' 2>/dev/null | awk -F/ '{print $NF}' | sort -u`
3. **Per-Backup File Count Verification:**
   - `for d in /tmp/booking_wars_* /tmp/bw_*; do if [ -d "$d/public/assets/cards/art" ]; then count=$(ls -1 "$d/public/assets/cards/art" 2>/dev/null | wc -l | tr -d ' '); echo "$d/public/assets/cards/art -> $count files"; fi; if [ -d "$d/dist/assets/cards/art" ]; then count=$(ls -1 "$d/dist/assets/cards/art" 2>/dev/null | wc -l | tr -d ' '); echo "$d/dist/assets/cards/art -> $count files"; fi; done`
4. **Binary Header, Pixel Dimension, Timestamp, Extended Attribute & Checksum Inspection of the 12 Existing `.jpg` Files:**
   - `for f in /Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/*.jpg; do echo "=== $(basename "$f") ==="; ls -l "$f"; file "$f"; sips -g pixelWidth -g pixelHeight -g format "$f"; shasum -a 256 "$f"; done`
   - `for f in /Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/*.jpg; do xattr -l "$f"; done`
5. **Cross-Codebase & Documentation Reference Grep:**
   - `grep -rnI -E "(freelance_grip\.jpg|audit_intern\.jpg|prof_hendershot\.jpg|senior_archivist\.jpg|asset_drone\.jpg|assistant_booking_coord\.jpg|shotgun_boom_rig\.jpg|lost_key_fob\.jpg|double_booked_4b\.jpg|emergency_coffee_stash\.jpg|OFFICIAL_CARD_ARTWORK|public/assets/cards/art)" /Users/stevensm/antigravity/Booking-Wars --exclude-dir=node_modules --exclude-dir=dist`
   - `grep -rnI "resolveCardArtwork" /Users/stevensm/antigravity/Booking-Wars/src/`

---

## 4. Findings Supported by Specific Evidence

### 4.1 Complete Investigation Table for the 10 Missing Official Card Artwork Files

Across the entire `/Users/stevensm/antigravity/Booking-Wars` workspace and all **69** `/tmp/booking_wars_*` and `/tmp/bw_*` physical backups, **zero** instances of the 10 missing filenames—or any alternate extension (`.jpeg`, `.png`, `.webp`, `.psd`, `.svg`) or alternate spelling (`asset_tag_drone.*`, `double_booked_studio.*`, `red_bull_stash.*`, `eleanor.*`, `hendershot.*`)—exist anywhere on disk.

| # | Target Filename | Card ID & `templateId` (`mock_controller.ts`) | Card Name, Type & Department | Registry Keys in `cardArtworkRegistry.ts` | Exact Original Exists? (Exact or Alternate/Near-Match) | Exact Existing Path | File Format & Dimensions | Matches Intended Card? | Original Asset or Derivative? | Safely Recoverable Without Alteration? | Runtime Fallback Behavior (2D & 3D) |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | `freelance_grip.jpg` | `bw-c-008` / `freelance_grip` ([`mock_controller.ts:152-169`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L152-L169)) | **Freelance Studio Grip** (`CHARACTER` · `COMMON` · `FACILITIES`) | `'freelance_grip'`, `'bw-c-008'` ([`cardArtworkRegistry.ts:40-41`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L40-L41)) | **No** (0 exact, 0 near-match, 0 alternate extension in workspace or `/tmp`) | **Confirmed Absent** (Expected: `/Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/freelance_grip.jpg`) | N/A (File absent on disk) | N/A (No file present; registry path matches intended card) | N/A (Never created/committed to disk) | **No** (Cannot be recovered from filesystem or backups; requires new asset creation/supply) | **2D:** `<img>` fires `onError` -> renders `<CardArtFallback>` (`FACILITIES` emerald studio SVG + `Hammer` icon). **3D:** Renders emerald gradient shield + `"FR"` initials on `512×768` pedestal canvas. |
| **2** | `audit_intern.jpg` | `bw-c-010` / `audit_intern` ([`mock_controller.ts:190-206`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L190-L206)) | **First-Year Audit Intern** (`CHARACTER` · `COMMON` · `ADMIN`) | `'audit_intern'`, `'bw-c-010'` ([`cardArtworkRegistry.ts:42-43`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L42-L43)) | **No** (0 exact, 0 near-match, 0 alternate extension in workspace or `/tmp`) | **Confirmed Absent** (Expected: `/Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/audit_intern.jpg`) | N/A (File absent on disk) | N/A (No file present; registry path matches intended card) | N/A (Never created/committed to disk) | **No** (Cannot be recovered from filesystem or backups; requires new asset creation/supply) | **2D:** `<img>` fires `onError` -> renders `<CardArtFallback>` (`ADMIN` rose studio SVG + `Clipboard` icon). **3D:** Renders amber/admin gradient shield + `"FI"` initials on `512×768` pedestal canvas. |
| **3** | `prof_hendershot.jpg` | `bw-c-011` / `prof_hendershot` ([`mock_controller.ts:207-226`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L207-L226)) | **Prof. Hendershot (Guest Lecturer)** (`CHARACTER` · `RARE` · `CHAOS`) | `'prof_hendershot'`, `'bw-c-011'` ([`cardArtworkRegistry.ts:44-45`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L44-L45)) | **No** (0 exact, 0 near-match, 0 alternate extension in workspace or `/tmp`) | **Confirmed Absent** (Expected: `/Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/prof_hendershot.jpg`) | N/A (File absent on disk) | N/A (No file present; registry path matches intended card) | N/A (Never created/committed to disk) | **No** (Cannot be recovered from filesystem or backups; requires new asset creation/supply) | **2D:** `<img>` fires `onError` -> renders `<CardArtFallback>` (`CHAOS` purple studio SVG + `Glasses` icon). **3D:** Renders purple gradient shield + `"PR"` initials on `512×768` pedestal canvas. |
| **4** | `senior_archivist.jpg` | `bw-c-012` / `senior_archivist` ([`mock_controller.ts:227-246`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L227-L246)) | **Senior Archivist Eleanor** (`CHARACTER` · `UNCOMMON` · `BOOKING`) | `'senior_archivist'`, `'bw-c-012'` ([`cardArtworkRegistry.ts:46-47`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L46-L47)) | **No** (0 exact, 0 near-match, 0 alternate extension in workspace or `/tmp`) | **Confirmed Absent** (Expected: `/Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/senior_archivist.jpg`) | N/A (File absent on disk) | N/A (No file present; registry path matches intended card) | N/A (Never created/committed to disk) | **No** (Cannot be recovered from filesystem or backups; requires new asset creation/supply) | **2D:** `<img>` fires `onError` -> renders `<CardArtFallback>` (`BOOKING` cyan studio SVG + `Archive` icon). **3D:** Renders purple/booking gradient shield + `"SE"` initials on `512×768` pedestal canvas. |
| **5** | `asset_drone.jpg` | `bw-c-013` / `asset_tag_drone` ([`mock_controller.ts:247-263`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L247-L263)) | **Sub-Basement Asset Drone** (`CHARACTER` · `COMMON` · `TECH`) | `'asset_tag_drone'`, `'asset_drone'`, `'bw-c-013'` ([`cardArtworkRegistry.ts:48-50`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L48-L50)) | **No** (Checked both `asset_drone.*` and `asset_tag_drone.*`; 0 matches in workspace or `/tmp`) | **Confirmed Absent** (Expected: `/Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/asset_drone.jpg`) | N/A (File absent on disk) | N/A (No file present; registry aliases both `asset_tag_drone` and `asset_drone`) | N/A (Never created/committed to disk) | **No** (Cannot be recovered from filesystem or backups; requires new asset creation/supply) | **2D:** `<img>` fires `onError` -> renders `<CardArtFallback>` (`TECH` amber studio SVG + `Cpu` icon). **3D:** Renders cyan/tech gradient shield + `"SU"` initials on `512×768` pedestal canvas. |
| **6** | `assistant_booking_coord.jpg` | `bw-c-019` / `assistant_booking_coord` ([`mock_controller.ts:358-378`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L358-L378)) | **Assistant Booking Coordinator** (`CHARACTER` · `UNCOMMON` · `BOOKING`) | `'assistant_booking_coord'`, `'bw-c-019'` ([`cardArtworkRegistry.ts:51-52`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L51-L52)) | **No** (0 exact, 0 near-match, 0 alternate extension in workspace or `/tmp`) | **Confirmed Absent** (Expected: `/Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/assistant_booking_coord.jpg`) | N/A (File absent on disk) | N/A (No file present; registry path matches intended card) | N/A (Never created/committed to disk) | **No** (Cannot be recovered from filesystem or backups; requires new asset creation/supply) | **2D:** `<img>` fires `onError` -> renders `<CardArtFallback>` (`BOOKING` cyan studio SVG + `Sparkles` default icon since `UserCheck` is unmapped in `getIconComponent`). **3D:** Renders `"AS"` initials on `512×768` pedestal canvas. |
| **7** | `shotgun_boom_rig.jpg` | `bw-c-020` / `shotgun_boom_rig` ([`mock_controller.ts:379-396`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L379-L396)) | **High-Gain Shotgun Boom Rig** (`EQUIPMENT` · `RARE` · `TECH`) | `'shotgun_boom_rig'`, `'bw-c-020'` ([`cardArtworkRegistry.ts:61-62`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L61-L62)) | **No** (0 exact, 0 near-match, 0 alternate extension in workspace or `/tmp`) | **Confirmed Absent** (Expected: `/Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/shotgun_boom_rig.jpg`) | N/A (File absent on disk) | N/A (No file present; registry path matches intended card) | N/A (Never created/committed to disk) | **No** (Cannot be recovered from filesystem or backups; requires new asset creation/supply) | **2D:** `<img>` fires `onError` -> renders `<CardArtFallback>` (`TECH` equipment lens/reticle SVG + `Mic` icon). **3D:** Renders brass gear badge (`⚙` + `+3/+1`) on `256×256` equipment canvas. |
| **8** | `lost_key_fob.jpg` | `bw-c-021` / `lost_key_fob` ([`mock_controller.ts:397-414`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L397-L414)) | **Lost Master Key Fob** (`EQUIPMENT` · `COMMON` · `FACILITIES`) | `'lost_key_fob'`, `'bw-c-021'` ([`cardArtworkRegistry.ts:63-64`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L63-L64)) | **No** (0 exact, 0 near-match, 0 alternate extension in workspace or `/tmp`) | **Confirmed Absent** (Expected: `/Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/lost_key_fob.jpg`) | N/A (File absent on disk) | N/A (No file present; registry path matches intended card) | N/A (Never created/committed to disk) | **No** (Cannot be recovered from filesystem or backups; requires new asset creation/supply) | **2D:** `<img>` fires `onError` -> renders `<CardArtFallback>` (`FACILITIES` equipment SVG + `Sparkles` default icon since `Key` is unmapped in `getIconComponent`). **3D:** Renders brass gear badge (`⚙` + `+0/+2`) on `256×256` canvas. |
| **9** | `double_booked_4b.jpg` | `bw-c-017` / `double_booked_studio` ([`mock_controller.ts:320-338`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L320-L338)) | **Double-Booked Studio 4B** (`INCIDENT` · `UNCOMMON` · `BOOKING`) | `'double_booked_studio'`, `'double_booked_4b'`, `'bw-c-017'` ([`cardArtworkRegistry.ts:73-75`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L73-L75)) | **No** (Checked both `double_booked_4b.*` and `double_booked_studio.*`; 0 matches in workspace or `/tmp`) | **Confirmed Absent** (Expected: `/Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/double_booked_4b.jpg`) | N/A (File absent on disk) | N/A (No file present; registry aliases both `double_booked_studio` and `double_booked_4b`) | N/A (Never created/committed to disk) | **No** (Cannot be recovered from filesystem or backups; requires new asset creation/supply) | **2D:** `<img>` fires `onError` -> renders `<CardArtFallback>` (`BOOKING` incident hazard triangle SVG + `Sparkles` default icon since `CalendarX` is unmapped in `getIconComponent`). |
| **10** | `emergency_coffee_stash.jpg` | `bw-c-022` / `red_bull_stash` ([`mock_controller.ts:415-433`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L415-L433)) | **Emergency Coffee Stash (Red Bull Reserve)** (`INCIDENT` · `COMMON` · `TECH`) | `'red_bull_stash'`, `'emergency_coffee_stash'`, `'bw-c-022'` ([`cardArtworkRegistry.ts:78-80`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L78-L80)) | **No** (Checked both `emergency_coffee_stash.*` and `red_bull_stash.*`; 0 matches in workspace or `/tmp`) | **Confirmed Absent** (Expected: `/Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/emergency_coffee_stash.jpg`) | N/A (File absent on disk) | N/A (No file present; registry aliases both `red_bull_stash` and `emergency_coffee_stash`) | N/A (Never created/committed to disk) | **No** (Cannot be recovered from filesystem or backups; requires new asset creation/supply) | **2D:** `<img>` fires `onError` -> renders `<CardArtFallback>` (`TECH` incident hazard triangle SVG + `Coffee` icon). |

---

### 4.2 Inventory of the 12 Existing Official `.jpg` Artwork Files in `public/assets/cards/art/`

All 12 existing official `.jpg` files in [`/Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/) were inspected using `ls -l`, `file`, `sips -g pixelWidth -g pixelHeight -g format`, and `shasum -a 256`. Every single file is a **1024×1024**, 8-bit, 3-component RGB baseline JFIF 1.01 JPEG at 300×300 DPI created between `11:20` and `11:23` on November 17, 2026:

| # | Existing Filename in `public/assets/cards/art/` | Mapped Card ID & `templateId` | Card Name & Type | Exact Byte Size | Modified Timestamp | `file` & `sips` Format / Dimensions | SHA-256 Checksum (First 16 Hex) | Status |
| :-: | :--- | :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| **1** | [`dave_maestro.jpg`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/dave_maestro.jpg) | `bw-c-001` / `dave_maestro` | **Dave, Patch Bay Maestro** (`CHARACTER` · `SUPERVISOR`) | `972,466` B | Nov 17 11:20 | JPEG (JFIF 1.01, 300 DPI, 8-bit RGB), **`1024 × 1024`** | `3f12270895474d45...` | **Present & Active** |
| **2** | [`sarah_cable.jpg`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/sarah_cable.jpg) | `bw-c-002` / `sarah_cable` | **Sarah, Cable Wrangler** (`CHARACTER` · `COMMON`) | `913,374` B | Nov 17 11:21 | JPEG (JFIF 1.01, 300 DPI, 8-bit RGB), **`1024 × 1024`** | `5cde131005e2f3e9...` | **Present & Active** |
| **3** | [`broadcast_4k_rig.jpg`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/broadcast_4k_rig.jpg) | `bw-c-003` / `broadcast_camera` | **Broadcast 4K Camera Rig** (`CHARACTER` · `RARE`) | `841,504` B | Nov 17 11:22 | JPEG (JFIF 1.01, 300 DPI, 8-bit RGB), **`1024 × 1024`** | `82e45d6b26c73793...` | **Present & Active** *(unblocked in Stage 8 Gate 3 via `'broadcast_camera'` alias)* |
| **4** | [`marcus_audio.jpg`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/marcus_audio.jpg) | `bw-c-004` / `marcus_audio` | **Marcus, Audio Wizard** (`CHARACTER` · `UNCOMMON`) | `861,291` B | Nov 17 11:21 | JPEG (JFIF 1.01, 300 DPI, 8-bit RGB), **`1024 × 1024`** | `d2091a6b82d0e0b8...` | **Present & Active** |
| **5** | [`projector_bulb_catastrophe.jpg`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/projector_bulb_catastrophe.jpg) | `bw-c-005` / `bulb_catastrophe` | **Projector Bulb Catastrophe** (`INCIDENT` · `UNCOMMON`) | `887,942` B | Nov 17 11:21 | JPEG (JFIF 1.01, 300 DPI, 8-bit RGB), **`1024 × 1024`** | `f07b4275285aebff...` | **Present & Active** |
| **6** | [`industrial_gaffer_tape.jpg`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/industrial_gaffer_tape.jpg) | `bw-c-006` / `gaffer_tape` | **Industrial Gaffer Tape** (`EQUIPMENT` · `COMMON`) | `756,382` B | Nov 17 11:21 | JPEG (JFIF 1.01, 300 DPI, 8-bit RGB), **`1024 × 1024`** | `c4f3bd5f162678bd...` | **Present & Active** |
| **7** | [`emergency_override.jpg`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/emergency_override.jpg) | `bw-c-007` / `emergency_override` | **Emergency Equipment Override** (`POLICY` · `RARE`) | `828,825` B | Nov 17 11:22 | JPEG (JFIF 1.01, 300 DPI, 8-bit RGB), **`1024 × 1024`** | `041f4a1ad9c9b149...` | **Present & Active** |
| **8** | [`maya_warden.jpg`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/maya_warden.jpg) | `bw-c-009` / `maya_warden` | **Maya, Equipment Warden** (`CHARACTER` · `SUPERVISOR`) | `842,646` B | Nov 17 11:21 | JPEG (JFIF 1.01, 300 DPI, 8-bit RGB), **`1024 × 1024`** | `82dfeab75be8e2ea...` | **Present & Active** |
| **9** | [`dark_roast_soundcraft.jpg`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/dark_roast_soundcraft.jpg) | `bw-c-014` / `coffee_spill` | **Dark Roast on the Soundcraft** (`INCIDENT` · `COMMON`) | `1,015,710` B | Nov 17 11:23 | JPEG (JFIF 1.01, 300 DPI, 8-bit RGB), **`1024 × 1024`** | `5608af695c3d036e...` | **Present & Active** *(unblocked in Stage 8 Gate 3 via `'coffee_spill'` alias)* |
| **10** | [`century_stands.jpg`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/century_stands.jpg) | `bw-c-015` / `c_stand_forest` | **Forest of Century Stands** (`POLICY` · `UNCOMMON`) | `896,825` B | Nov 17 11:22 | JPEG (JFIF 1.01, 300 DPI, 8-bit RGB), **`1024 × 1024`** | `b77540ad557b1018...` | **Present & Active** *(unblocked in Stage 8 Gate 3 via `'c_stand_forest'` alias)* |
| **11** | [`walkie_talkie.jpg`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/walkie_talkie.jpg) | `bw-c-016` / `admin_walkie_talkie` | **Admin Walkie-Talkie (Channel 3)** (`EQUIPMENT` · `COMMON`) | `771,078` B | Nov 17 11:23 | JPEG (JFIF 1.01, 300 DPI, 8-bit RGB), **`1024 × 1024`** | `c074bed095c6dbef...` | **Present & Active** *(unblocked in Stage 8 Gate 3 via `'admin_walkie_talkie'` alias)* |
| **12** | [`overdue_red_notice.jpg`](file:///Users/stevensm/antigravity/Booking-Wars/public/assets/cards/art/overdue_red_notice.jpg) | `bw-c-018` / `overdue_red_notice` | **Overdue Equipment Red Notice** (`INCIDENT` · `COMMON`) | `783,689` B | Nov 17 11:23 | JPEG (JFIF 1.01, 300 DPI, 8-bit RGB), **`1024 × 1024`** | `25bb1d2a91b98983...` | **Present & Active** |

**Total Size of the 12 On-Disk Official `.jpg` Assets:** `10,371,732` bytes (~`10.37 MB`).

---

### 4.3 Chronological & Architectural Provenance of the 12 Present vs. 10 Missing Files

1. **Initial Stage V1 Artwork Generation Batch (Nov 17, 2026, `11:20–11:23`):**
   - The `public/assets/` directory tree (`board/`, `cards/art/`, `cards/frames/`, `icons/`) was created on **Nov 17 at 11:19**.
   - Between **Nov 17 at 11:20 and 11:23**, exactly 12 `1024×1024` `.jpg` illustrations were generated and written to `public/assets/cards/art/` at a rate of ~3–4 images per minute (`dave_maestro.jpg` at 11:20; `industrial_gaffer_tape.jpg`, `marcus_audio.jpg`, `maya_warden.jpg`, `projector_bulb_catastrophe.jpg`, `sarah_cable.jpg` at 11:21; `broadcast_4k_rig.jpg`, `century_stands.jpg`, `emergency_override.jpg` at 11:22; `dark_roast_soundcraft.jpg`, `overdue_red_notice.jpg`, `walkie_talkie.jpg` at 11:23).
   - Generation stopped at `11:23` after 12 of the 22 official cards in `CARD_LIBRARY` had received `.jpg` files.
   - However, [`src/ui/archive/cardArtworkRegistry.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L25-L89) was authored with speculative `/assets/cards/art/*.jpg` paths for all 22 cards in `CARD_LIBRARY`, even though the remaining 10 `.jpg` files were never written to disk.
2. **Stage 8 Gate 3 Registry Alias Alignment ([`STAGE8_ARTWORK_RECOVERY_REPORT.md`](file:///Users/stevensm/antigravity/Booking-Wars/STAGE8_ARTWORK_RECOVERY_REPORT.md#L10-L24)):**
   - Prior to Stage 8 Gate 3, 7 cards in `CARD_LIBRARY` had `templateId` values in [`src/ui/mock_controller.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts) that differed from the keys in `OFFICIAL_CARD_ARTWORK`.
   - Four of those 7 (`broadcast_camera` -> `broadcast_4k_rig.jpg`, `coffee_spill` -> `dark_roast_soundcraft.jpg`, `c_stand_forest` -> `century_stands.jpg`, `admin_walkie_talkie` -> `walkie_talkie.jpg`) actually had `.jpg` files on disk since Nov 17, and adding their `templateId` aliases in Stage 8 Gate 3 unblocked all 4 in the live UI (raising live loaded `.jpg` artwork from `8/22` to `12/22`).
   - The remaining 3 alias mismatches (`asset_tag_drone` -> `asset_drone.jpg`, `double_booked_studio` -> `double_booked_4b.jpg`, `red_bull_stash` -> `emergency_coffee_stash.jpg`) were also aliased in `cardArtworkRegistry.ts`, alongside the 7 other missing cards (`freelance_grip`, `audit_intern`, `prof_hendershot`, `senior_archivist`, `assistant_booking_coord`, `shotgun_boom_rig`, `lost_key_fob`), totaling the **10 missing `.jpg` files**.

---

## 5. Confirmed Issues

1. **10 Official Built-In Cards Lack Static `.jpg` Artwork Files on Disk (Unrecoverable from Local Filesystem or Backups):**
   - Verified across `/Users/stevensm/antigravity/Booking-Wars` and all 69 `/tmp/booking_wars_*` backups: `freelance_grip.jpg`, `audit_intern.jpg`, `prof_hendershot.jpg`, `senior_archivist.jpg`, `asset_drone.jpg`, `assistant_booking_coord.jpg`, `shotgun_boom_rig.jpg`, `lost_key_fob.jpg`, `double_booked_4b.jpg`, and `emergency_coffee_stash.jpg` were never saved to disk.
2. **Non-Null Dead Paths Returned by `resolveCardArtwork()` Trigger Unnecessary Failed `<img>` Network Requests Before Fallback:**
   - Because `OFFICIAL_CARD_ARTWORK` ([`src/ui/archive/cardArtworkRegistry.ts:40-80`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L40-L80)) registers `/assets/cards/art/<name>.jpg` for all 10 missing files, `resolveCardArtwork()` returns a non-null URL string rather than `null` (contrary to the JSDoc comment at [`cardArtworkRegistry.ts:96`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L96): *"3. Returns null (which activates the procedural high-fidelity illustration generator)"*).
   - Consequently, in [`CardView.tsx:136-137,272-280`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardView.tsx#L272-L280) and [`BoardMinionTile.tsx:68-73,170-189`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/BoardMinionTile.tsx#L170-L189), React initially renders an `<img src="/assets/cards/art/..." />` element that makes a browser request for a nonexistent static file, fails, triggers `onError={() => setImageError(true)}`, and only then re-renders `<CardArtFallback />` on a second React render pass.
   - Similarly, in 3D mode ([`cardTextureGenerator.ts:301-316`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/utils/cardTextureGenerator.ts#L301-L316) and `:399-411`), `getMinionCanvasTexture` and `getEquipmentCanvasTexture` allocate an `HTMLImageElement` in `imageElementCache` and attempt to load the missing `.jpg` URL asynchronously (which silently fails and leaves the initial procedural canvas draw in place).
3. **4 Missing Icon Mappings in `CardView.tsx` `getIconComponent()` Affect 3 of the 10 Missing-Art Cards During 2D Fallback:**
   - When `CardView.tsx` falls back to `<CardArtFallback />` ([`CardView.tsx:283-305`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardView.tsx#L283-L305)), it overlays `<IconComp />` in the center of the card window using `getIconComponent(card.iconName)` ([`CardView.tsx:60-78`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardView.tsx#L60-L78)).
   - However, [`mock_controller.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts) assigns 5 `iconName` values that are **not** included in the `switch (iconName)` statement in `getIconComponent`:
     - `'UserCheck'` (`bw-c-019` *Assistant Booking Coordinator*, [`mock_controller.ts:377`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L377) — **missing `.jpg`**) -> falls back to generic `Sparkles` icon.
     - `'Key'` (`bw-c-021` *Lost Master Key Fob*, [`mock_controller.ts:413`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L413) — **missing `.jpg`**) -> falls back to generic `Sparkles` icon.
     - `'CalendarX'` (`bw-c-017` *Double-Booked Studio 4B*, [`mock_controller.ts:337`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts#L337) — **missing `.jpg`**) -> falls back to generic `Sparkles` icon.
     - (`'Cable'` on `bw-c-002`, `'Radio'` on `bw-c-016`, and `'AlertTriangle'` on `bw-c-018` are also omitted from `getIconComponent`, though those 3 cards have on-disk `.jpg` files so their fallback icon is rarely seen.)
4. **CardView `imageError` State Does Not Reset When `card` Prop Changes on a Reused Component Instance:**
   - Unlike [`BoardMinionTile.tsx:71-73`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/BoardMinionTile.tsx#L71-L73) (which runs `useEffect(() => { setImageError(false); }, [resolvedArtUrl])`), [`CardView.tsx:125`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardView.tsx#L125) initializes `const [imageError, setImageError] = useState(false)` without resetting it when `resolvedArtUrl` changes. If a parent container reuses a `<CardView>` instance without changing its React `key` (for example, inside `CardInspectorModal.tsx:89` if `currentCard` transitions from a card with a missing `.jpg` to a card with a valid `.jpg`), `imageError` would remain `true` and suppress valid artwork.

---

## 6. Suspected Issues

1. **Interrupted Stage V1 Image Generation Pass (Nov 17, 2026):**
   - Based on the timestamps of the 12 existing `.jpg` files (`Nov 17 11:20` through `11:23`, ~15–20 seconds per image) and the structure of `OFFICIAL_CARD_ARTWORK` in `cardArtworkRegistry.ts`, it is strongly suspected that an image-generation subagent or asset export batch was interrupted or hit a tool/quota limit after producing 12 of the 22 planned `1024×1024` card illustrations during the Stage V1 Master Visual Overhaul.
2. **Vite SPA Fallback Behavior on Missing `/assets/cards/art/*.jpg` Requests:**
   - In Vite dev server mode (`http://127.0.0.1:3098/`), requesting a missing `/assets/cards/art/<missing>.jpg` path either returns HTTP 404 or an SPA HTML fallback (`text/html`), which causes `<img>` decoding to fail and invoke `onError`. While `onError` cleanly recovers to `<CardArtFallback />` in 2D (`CardView.tsx` and `BoardMinionTile.tsx`), it still incurs 10 wasted asset requests whenever the full Card Collection or Deck Builder catalog mounts.

---

## 7. Unknowns

1. **External Art Source Outside the Local Machine / User Account:**
   - Because the sandbox and read-only scope restrict inspection to `/Users/stevensm/antigravity/Booking-Wars` and `/tmp`, it is unknown whether the project owner holds external concept art, physical card scans, or local files outside the workspace for any of the 10 missing official built-in cards, or whether all 10 were intended to be AI-generated `1024×1024` illustrations matching the other 12 files in `public/assets/cards/art/`.

---

## 8. Recommended Future Actions (Do NOT Implement in This Read-Only Investigation)

For a future Director-authorized artwork completion milestone:

1. **Option 1 (Preferred for Full Visual Parity — Generate or Supply the 10 Missing `1024×1024` `.jpg` Illustrations):**
   - With explicit user authorization (per `AGENTS.md` Section 6.3), generate or commission the 10 missing `1024×1024` JFIF `.jpg` illustrations in the established Booking Wars broadcast-studio tabletop aesthetic and place them at their exact registered paths in `public/assets/cards/art/`:
     1. `public/assets/cards/art/freelance_grip.jpg` (*Freelance Studio Grip* — exhausted studio grip with sandbags and espresso by C-stands)
     2. `public/assets/cards/art/audit_intern.jpg` (*First-Year Audit Intern* — eager intern with barcode scanner and clipboard in equipment cage)
     3. `public/assets/cards/art/prof_hendershot.jpg` (*Prof. Hendershot (Guest Lecturer)* — tenured film professor with 1980s 16mm/celluloid reel and glasses)
     4. `public/assets/cards/art/senior_archivist.jpg` (*Senior Archivist Eleanor* — stern archivist at booking desk with 1997 BetaSP tapes and late fine ledger)
     5. `public/assets/cards/art/asset_drone.jpg` (*Sub-Basement Asset Drone* — hovering automated inventory drone scanning RFID tags near door G-104)
     6. `public/assets/cards/art/assistant_booking_coord.jpg` (*Assistant Booking Coordinator* — calm booking desk coordinator organizing chaotic yellow reservation slips)
     7. `public/assets/cards/art/shotgun_boom_rig.jpg` (*High-Gain Shotgun Boom Rig* — carbon-fiber boom pole with blimp wind protection and XLR coil)
     8. `public/assets/cards/art/lost_key_fob.jpg` (*Lost Master Key Fob* — brass master key ring and electronic RFID fob behind a studio vending machine)
     9. `public/assets/cards/art/double_booked_4b.jpg` (*Double-Booked Studio 4B* — two film crews arguing outside Studio 4B door with conflicting booking slips)
     10. `public/assets/cards/art/emergency_coffee_stash.jpg` (*Emergency Coffee Stash (Red Bull Reserve)* — open lighting road case revealing glowing energy drink cans and gummy worms)
   - Because all 10 paths and compatibility aliases (`asset_tag_drone`, `double_booked_studio`, `red_bull_stash`) are already wired in [`src/ui/archive/cardArtworkRegistry.ts`](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardArtworkRegistry.ts#L40-L80), dropping the 10 `.jpg` files into `public/assets/cards/art/` will activate all 10 cards across 2D and 3D views with zero engine or bridge changes (only updating the `12 present / 10 missing` count assertion in `stage8_starter_deck_artwork.test.ts:314-315`).
2. **Option 2 (Minor Polish in `CardView.tsx` if Any Cards Ever Use Fallback Art):**
   - Add `useEffect(() => { setImageError(false); }, [resolvedArtUrl]);` to `CardView.tsx` (matching `BoardMinionTile.tsx:71-73`) so reused `<CardView>` instances reset their error flag when switching cards.
   - Map `'UserCheck'`, `'Key'`, `'CalendarX'`, `'Cable'`, `'Radio'`, and `'AlertTriangle'` inside `getIconComponent()` in `CardView.tsx:60-78` so fallback cards display their specific Lucide icons rather than the default `Sparkles` icon.

---

## 9. Explicit Confirmation of Read-Only Compliance

I explicitly confirm that:
- **Zero** existing project source files, configuration files, test files, artwork binaries, `/tmp` backups, IndexedDB stores, localStorage data, or existing `.md` reports were modified, copied, renamed, converted, deleted, or replaced during this investigation.
- **Zero** Git/GitHub commands and **zero** browser launches were executed.
- The **only** file created by `@inv-artwork` is this new investigation deliverable: [`/Users/stevensm/antigravity/Booking-Wars/STAGE8_SUBAGENT_ARTWORK_INVESTIGATION.md`](file:///Users/stevensm/antigravity/Booking-Wars/STAGE8_SUBAGENT_ARTWORK_INVESTIGATION.md).
