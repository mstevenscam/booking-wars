# BOOKING WARS — OVERNIGHT REMAINING WORK & TECHNICAL DEBT BACKLOG

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Date:** 2026-11-24  
**Status:** Ready for next Director-authorized visual/design stage (Stage 9 Official Set 1 design decisions + Future UX & Main Menu stage).

---

## 1. Blocked / Out-of-Scope Items Left Untouched

1. **10 Filtered-Out Imported Archive Variations (`74` Archive Variations vs `64` Live Playable Imported Cards):**
   - Documented in `STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md` and `OVERNIGHT_CARD_DATA_INTEGRITY_REPORT.md`. Left untouched per Section 14 (zero IndexedDB / imported-card / `VALID_EFFECTS` mutations without authorization).
2. **10 Missing Official Card `.jpg` Source Files:**
   - Confirmed absent across workspace and all backups (`STAGE8_ARTWORK_RECOVERY_REPORT.md`); all 10 now render cleanly with corrected specific Lucide fallback icons in `CardView.tsx`.
3. **All 12 Frozen Director `HOLD` Decisions (`Q1–Q8`, `E-23`, `E-25`, `E-27`, `E-28`):**
   - Preserved 100% untouched.
4. **Stage 9 Official Set 1 Unresolved Design Decisions (`D1–D11`, `S1–S3`):**
   - Awaiting Director approval in [STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md).
5. **Approved Future UX, Admin & Main Menu Stage (`UX-00` through `UX-04`):**
   - Documented in [FUTURE_UX_ADMIN_AND_MAIN_MENU_ROADMAP.md](file:///Users/stevensm/antigravity/Booking-Wars/FUTURE_UX_ADMIN_AND_MAIN_MENU_ROADMAP.md); awaiting Director Concept Selection (`UX-00`), Queue interaction decision (`UX-01`), and implementation authorization.

---

## 2. Remaining Technical Debt (Low-Priority, Non-Blocking)

1. **Further `BattlefieldScreen.tsx` Modularization & Inline-Prop Memoization:**
   - Still `~2,770` lines; inline callback closures limit `React.memo` effectiveness during `pointermove` attack aiming. Deferred to avoid risky rewrite during overnight stabilization (recommended incrementally alongside UX-01/UX-02).
2. **Remaining 3D Static Environment / Prop Material Disposal:**
   - `EquipmentBadge.tsx`, `environments/*.tsx`, and `props/*.tsx` allocate `useMemo` materials without unmount `.dispose()`. Low impact now that 3D is lazy-loaded and primary texture/badge/bay/plinth leaks are fixed.
3. **Unused `package.json` Dependencies (`@react-three/drei`, `motion`, `express`, `dotenv`):**
   - Left untouched per Section 14 dependency freeze; safe to prune when `package.json` edits are later authorized.
4. **Height-Constrained Viewports (`<= 800px` Height):**
   - Hand-over-bay overlap on shorter screens (`1366×768` down to `900×700`) is best resolved naturally when **UX-01** removes the central Booking Queue window and recovers vertical battlefield space.
5. **First-Time Player UX Polish (`STAGE8_SUBAGENT_PLAYER_UX_AUDIT.md`):**
   - Department display label alignment (`CHAOS → "1/1"`), `Prof. Hendershot` `isExhausted: true` catalog overlay, unwired Settings toggles, and live Combat Log rendering remain queued for the visual/UX polish stage.
