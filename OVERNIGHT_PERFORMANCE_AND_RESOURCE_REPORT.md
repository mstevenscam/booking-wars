# BOOKING WARS — OVERNIGHT PERFORMANCE & GPU RESOURCE DISPOSAL REPORT (WORK PACKAGE D)

**Program:** BOOKING WARS Overnight Pre-Visual Release Readiness Program  
**Worker:** Worker 2 (`overnight-perf-3d`)  
**Scope:** Work Package D (Lazy-Load Optional 3D Arena & GPU Resource Disposal) + Targeted `BattlefieldScreen.tsx` Cleanup  
**Verification Standard:** Strictly distinguishes physically executed & measured metrics from code-level static/structural analysis (per `MULTI_AGENT_ENGINEERING_PROTOCOL.md` §5).

---

## 1. Executive Summary

Work Package D decoupled the optional Three.js / React Three Fiber 3D arena from the primary 2D entry bundle and remediated all remaining 3D GPU resource and DOM timer leaks identified in `STAGE8_SUBAGENT_TECHNICAL_DEBT_AUDIT.md`, with **zero visual, lighting, layout, or gameplay rule changes**.

- **Initial 2D JS Entry Chunk Reduction (Measured via `vite build`):**
  - **Before:** `1,976.37 kB` raw / `500.08 kB` gzip (monolithic `index` chunk bundling `three` and `@react-three/fiber` on initial 2D load).
  - **After:** `1,007.78 kB` raw / `246.09 kB` gzip for the initial `index` entry chunk (**-968.59 kB raw / -49.01%**, **-253.99 kB gzip / -50.79%**), with the optional 3D arena isolated into an on-demand lazy chunk (`Battlefield3DCanvas-*.js`: `969.45 kB` raw / `254.67 kB` gzip) that is downloaded only when a player toggles into `3D ARENA`.
- **GPU & Timer Resource Lifecycle Remediation:**
  - Bounded LRU eviction (`MAX_EQUIPMENT_TEXTURES = 64`, `MAX_IMAGE_ELEMENTS = 128`) + GPU `.dispose()` and `{ once: true }` image load listeners in [cardTextureGenerator.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/utils/cardTextureGenerator.ts), plus full teardown via `disposeAllCardTextures()` wired to [Battlefield3DCanvas.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/Battlefield3DCanvas.tsx) unmount.
  - Per-instance material disposal on unmount in [DamageBadge3D.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/vfx/DamageBadge3D.tsx).
  - Hoisted 6 static shared materials to module scope in [TacticalBaySocket.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/TacticalBaySocket.tsx) (eliminating up to 120 duplicate `MeshStandardMaterial` instances across 20 bays).
  - Removed 4 dead unused bay materials (`bayEmpty`, `bayOccupied`, `bayHovered`, `baySelected`) and added unmount `.dispose()` in [TabletopPlinth.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/TabletopPlinth.tsx).
  - Tracked all component-scoped `setTimeout` calls via `timersRef` in [BattlefieldScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx) with automatic cleanup on unmount, and removed unused dead imports (`CardView`, `BattlefieldDioramas`).

---

## 2. Measured Production Bundle Metrics (`npm run build`)

All figures below were physically measured by running `npm run build` (`vite v8.3.8` production build):

| Bundle Asset | Before (Raw) | Before (Gzip) | After (Raw) | After (Gzip) | Delta (Raw / Gzip) |
| :--- | ---: | ---: | ---: | ---: | ---: |
| **Initial Entry JS (`dist/assets/index-*.js`)** | `1,976.37 kB` | `500.08 kB` | **`1,007.78 kB`** | **`246.09 kB`** | **`-968.59 kB (-49.01%)` / `-253.99 kB (-50.79%)`** |
| **Lazy 3D Arena Chunk (`dist/assets/Battlefield3DCanvas-*.js`)** | *(bundled in entry)* | *(bundled in entry)* | **`969.45 kB`** | **`254.67 kB`** | Loaded on demand only when `viewMode === '3D'` |
| `dist/assets/web-*.js` | `392.11 kB` | `72.50 kB` | `392.11 kB` | `72.50 kB` | `0.00 kB` (unchanged) |
| `dist/assets/rolldown-runtime-*.js` | `0.72 kB` | `0.42 kB` | `0.72 kB` | `0.42 kB` | `0.00 kB` (unchanged) |
| `dist/assets/index-*.css` | `231.42 kB` | `29.24 kB` | `231.42 kB` | `29.24 kB` | `0.00 kB` (unchanged) |

---

## 3. Detailed Changes by File (Exclusive Ownership Scope)

1. **[src/ui/screens/BattlefieldScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx)**
   - Replaced static barrel import `import { Battlefield3DErrorBoundary, Battlefield3DCanvas, createActionBridge3D } from '../components/battlefield3d'` with direct imports of `Battlefield3DErrorBoundary` and `createActionBridge3D` (neither imports `three`) and `React.lazy(() => import('../components/battlefield3d/Battlefield3DCanvas').then(m => ({ default: m.Battlefield3DCanvas })))`.
   - Wrapped `<Battlefield3DCanvas ... />` inside `<React.Suspense fallback={...}>` within the `viewMode === '3D'` `<Battlefield3DErrorBoundary>` branch. Kept `2D` as the default `viewMode`, preserved the `2D BOARD / 3D ARENA` toggle, all 3 battlefield themes, error boundary recovery, and WebGL context-loss fallback.
   - Added a component-scoped `timersRef` set (`Set<ReturnType<typeof globalThis.setTimeout>>`) and wrapper that registers every component `setTimeout` ID, deletes it on completion, and clears all pending timers on unmount.
   - Removed confirmed dead unused imports (`CardView` and `IntakeDockDiorama` / `AuditVaultDiorama` / `TechDeskDiorama` / `DispatchBayDiorama` from `BattlefieldDioramas`).

2. **[src/ui/components/battlefield3d/utils/cardTextureGenerator.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/utils/cardTextureGenerator.ts)**
   - Added bounded LRU eviction (`MAX_EQUIPMENT_TEXTURES = 64`) for `equipmentTextureCache` that calls `.dispose()` on evicted `THREE.CanvasTexture` instances and refreshes recency on cache hit.
   - Added bounded eviction (`MAX_IMAGE_ELEMENTS = 128`) for `imageElementCache`.
   - Standardized image `load` listeners to `{ once: true }` to prevent listener accumulation on shared `HTMLImageElement` entries.
   - Added and exported `disposeAllCardTextures()` and `getTextureCacheSizes()` so all cached minion & equipment `CanvasTexture` instances are deterministically disposed on 3D arena teardown.

3. **[src/ui/components/battlefield3d/Battlefield3DCanvas.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/Battlefield3DCanvas.tsx) & [src/ui/components/battlefield3d/index.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/index.ts)**
   - Invoked `disposeAllCardTextures()` in the `Battlefield3DCanvas` unmount cleanup effect so toggling back to 2D or leaving a match releases cached GPU canvas textures.
   - Re-exported texture cache disposal and diagnostic helpers from `battlefield3d/index.ts`.

4. **[src/ui/components/battlefield3d/vfx/DamageBadge3D.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/vfx/DamageBadge3D.tsx)**
   - Added a `useEffect` cleanup hook that calls `.dispose()` on `materials.backing`, `materials.rim`, and `materials.labelFace` whenever the memoized material set is replaced or the badge unmounts (without disposing the shared cached `textTexture`).

5. **[src/ui/components/battlefield3d/TacticalBaySocket.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/TacticalBaySocket.tsx)**
   - Hoisted the 6 static `THREE.MeshStandardMaterial` instances (`emptyTrayFloor`, `recessedBrassBezel`, `cornerBracket`, `hoverHighlight`, `legalTargetGlow`, `hoverDropBeam`) to module scope (matching `MinionPedestal.tsx`), eliminating `6 × N` duplicate material allocations across 10–20 bays.

6. **[src/ui/components/battlefield3d/TabletopPlinth.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/TabletopPlinth.tsx)**
   - Removed the 4 confirmed unused dead materials (`bayEmpty`, `bayOccupied`, `bayHovered`, `baySelected`) and added a `useEffect` unmount cleanup that disposes the 4 active plinth materials (`chassis`, `tabletopFelt`, `brassTrim`, `brassDividingLine`).

7. **[src/ui/archive/tests/overnight_3d_lazy_disposal.test.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/tests/overnight_3d_lazy_disposal.test.ts)**
   - Created 7 new behavioral and structural regression tests covering lazy 3D splitting, dead import/timer cleanup, 2D default & 3D Suspense rendering, bounded LRU texture eviction + `.dispose()`, `disposeAllCardTextures()`, and material lifecycle management across `DamageBadge3D`, `TacticalBaySocket`, and `TabletopPlinth`.

---

## 4. Verification Evidence (Measured vs. Structural)

### A. Physically Executed & Measured
- **TypeScript Compilation (`npx tsc --noEmit`):** Exited with code `0` (`0` errors).
- **Production Bundle Build (`npm run build`):** Exited with code `0` in `386ms`; initial JS entry chunk reduced from `1,976.37 kB` (`500.08 kB` gzip) to `1,007.78 kB` (`246.09 kB` gzip), and lazy 3D chunk emitted at `969.45 kB` (`254.67 kB` gzip).
- **Targeted & Gate Test Suites (`node --import tsx --test ...`):**
  - `overnight_3d_lazy_disposal.test.ts`: **7 / 7 passed**
  - `stage4b_remediation.test.ts`: **16 / 16 passed**
  - `gameplay_stability_remediation.test.ts`: **11 / 11 passed**
  - `gate4a_foundation.test.ts` + `gate4b_1`..`gate4b_6`: **55 / 55 passed**
  - **Combined Total:** **89 / 89 tests passed (0 failures)**.

### B. Scope & Measurement Boundaries
- Runtime GPU frame rate (FPS) was **not** claimed from `requestAnimationFrame` or headless Node tests; GPU memory reclamation and material/texture `.dispose()` execution were verified via direct unit execution of `cardTextureGenerator` cache eviction/teardown callbacks and component unmount lifecycle hooks.
