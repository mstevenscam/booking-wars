# BOOKING WARS — STAGE 8 SUBAGENT TECHNICAL DEBT & PERFORMANCE INVESTIGATION REPORT
## Assignment D: Read-Only Architecture, Bundle, 3D Import Graph, Memory & Main-Thread Audit

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Investigator:** `@inv-tech-debt` (Independent Read-Only Technical Debt & Performance Subagent)  
**Date:** November 23, 2026  
**Access Mode:** STRICTLY READ-ONLY (Zero existing files modified; zero Git commands; zero browser launches)  
**Deliverable Path:** `/Users/stevensm/antigravity/Booking-Wars/STAGE8_SUBAGENT_TECHNICAL_DEBT_AUDIT.md`

---

## 1. INVESTIGATION SCOPE

This report documents an independent, strictly read-only technical debt and performance audit of the **BOOKING WARS** frontend, 3D rendering subsystem, and bridge architecture. Per the Stage 8 Assignment D directive and [MULTI_AGENT_ENGINEERING_PROTOCOL.md](file:///Users/stevensm/antigravity/Booking-Wars/MULTI_AGENT_ENGINEERING_PROTOCOL.md), this investigation evaluates:

1. **[BattlefieldScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx) Monolith Analysis:** Exact line count, byte size, React hook inventory (`useState`, `useEffect`, `useMemo`, `useRef`), distinct functional responsibilities, internal coupling, and static test-harness constraints.
2. **Initial JS/CSS Bundle & Dependency Graph Audit:** Exact built asset byte and gzip sizes in `dist/assets/`, [vite.config.ts](file:///Users/stevensm/antigravity/Booking-Wars/vite.config.ts) bundling configuration, and [package.json](file:///Users/stevensm/antigravity/Booking-Wars/package.json) dependencies (identifying eagerly bundled libraries, dynamic chunks, and completely unused packages).
3. **Three.js / `@react-three/fiber` / `@react-three/drei` Import Graph & Lazy-Loading Feasibility:** Tracing static vs. dynamic imports from [App.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/App.tsx) -> [BattlefieldScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx) -> [battlefield3d/index.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/index.ts) -> [Battlefield3DCanvas.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/Battlefield3DCanvas.tsx), verifying whether the 3D engine is eagerly loaded into the default 2D bundle, and evaluating `React.lazy` + `Suspense` deferral constraints (including SSR `renderToStaticMarkup` test compatibility).
4. **3D Texture, Material, and Geometry Lifecycle Audit:** Inspecting allocation, caching, and GPU `.dispose()` behavior across [cardTextureGenerator.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/utils/cardTextureGenerator.ts), [MinionPedestal.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/MinionPedestal.tsx), [EquipmentBadge.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/EquipmentBadge.tsx), [DamageBadge3D.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/vfx/DamageBadge3D.tsx), [TabletopPlinth.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/TabletopPlinth.tsx), [TacticalBaySocket.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/TacticalBaySocket.tsx), [Battlefield3DCanvas.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/Battlefield3DCanvas.tsx), [qualityManager.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/qualityManager.ts), `environments/*.tsx`, and `props/*.tsx` — reconciling what Stage 7 Gate 2 fixed versus what remains un-disposed or un-cached.
5. **Main-Thread Workload, Re-Render Boundaries & Timer Audit:** Evaluating React re-render boundaries (`React.memo` vs. inline closure props), pointer/hover state churn, uncleaned `setTimeout` chains, and the 1,885-line [matchBridge.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/matchBridge.ts) synchronous state projection overhead (`convertEngineToVisualState`).
6. **Component Boundaries & Safe Future Modularization Plan:** Formulating a phased, non-breaking modularization and code-splitting roadmap that respects existing regression tests and architectural invariants without executing any unauthorized code changes in this pass.

---

## 2. FILES AND DIRECTORIES INSPECTED

### 2.1 Configuration, Build Output & Root Documentation
- [package.json](file:///Users/stevensm/antigravity/Booking-Wars/package.json) (44 lines, 1,104 bytes)
- [vite.config.ts](file:///Users/stevensm/antigravity/Booking-Wars/vite.config.ts) (22 lines, 646 bytes)
- [dist/index.html](file:///Users/stevensm/antigravity/Booking-Wars/dist/index.html) (19 lines, 1,000 bytes)
- `dist/assets/index-89OZF_bg.js` (1,975,614 bytes raw / 495,350 bytes gzip)
- `dist/assets/web-CVcSNKK7.js` (392,106 bytes raw / 71,918 bytes gzip)
- `dist/assets/index-CCi1uZIq.css` (231,142 bytes raw / 29,116 bytes gzip)
- [MULTI_AGENT_ENGINEERING_PROTOCOL.md](file:///Users/stevensm/antigravity/Booking-Wars/MULTI_AGENT_ENGINEERING_PROTOCOL.md) (320 lines, 23,823 bytes)
- [STAGE8_BASELINE.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE8_BASELINE.md) (107 lines, 10,988 bytes)
- [OVERNIGHT_REMAINING_WORK.md](file:///Users/stevensm/antigravity/Booking-Wars/OVERNIGHT_REMAINING_WORK.md) (94 lines, 12,388 bytes)
- [STAGE_7_GATE_1_DIAGNOSIS_AND_RECOMMENDATION.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE_7_GATE_1_DIAGNOSIS_AND_RECOMMENDATION.md) (357 lines, 69,515 bytes)
- [STAGE_7_FINAL_IMPLEMENTATION_REPORT.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE_7_FINAL_IMPLEMENTATION_REPORT.md) (182 lines, 20,128 bytes)

### 2.2 Application Shell, Screens & Styling (`src/`)
- [src/App.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/App.tsx) (200 lines, 8,147 bytes)
- [src/index.css](file:///Users/stevensm/antigravity/Booking-Wars/src/index.css) (1,772 lines, 48,682 bytes)
- [src/ui/mock_controller.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts) (1,522 lines, 51,988 bytes)
- [src/ui/screens/BattlefieldScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx) (2,775 lines, 134,558 bytes)
- [src/ui/screens/CommandCenterScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/CommandCenterScreen.tsx) (1,452 lines, 81,214 bytes)
- [src/ui/screens/DeckBuilderScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/DeckBuilderScreen.tsx) (1,045 lines, 41,808 bytes)
- [src/ui/screens/CardArchiveScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/CardArchiveScreen.tsx) (902 lines, 41,880 bytes)
- [src/ui/screens/MainMenuScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/MainMenuScreen.tsx) (575 lines, 29,232 bytes)
- [src/ui/screens/CardCollectionScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/CardCollectionScreen.tsx) (558 lines, 22,006 bytes)
- [src/ui/screens/SettingsScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/SettingsScreen.tsx) (229 lines, 10,800 bytes)

### 2.3 2D UI Components (`src/ui/components/`)
- [CardView.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardView.tsx) (427 lines, 17,962 bytes)
- [BoardMinionTile.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/BoardMinionTile.tsx) (356 lines, 17,070 bytes)
- [CardInspectorModal.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardInspectorModal.tsx) (306 lines, 14,345 bytes)
- [BattlefieldDioramas.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/BattlefieldDioramas.tsx) (277 lines, 15,966 bytes)
- [CardArtFallback.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/CardArtFallback.tsx) (258 lines, 11,493 bytes)
- [QueueConveyor.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/QueueConveyor.tsx) (187 lines, 9,018 bytes)
- [HandFan.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/HandFan.tsx) (178 lines, 7,654 bytes)
- [HeroPortrait.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/HeroPortrait.tsx) (168 lines, 8,280 bytes)
- [TopNavigation.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/TopNavigation.tsx) (136 lines, 6,217 bytes)
- [MoraleOrb.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/MoraleOrb.tsx) (101 lines, 4,408 bytes)
- [TargetingArrow.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/TargetingArrow.tsx) (87 lines, 2,369 bytes)
- [ShiftResourceMeter.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/ShiftResourceMeter.tsx) (70 lines, 2,430 bytes)
- [ShiftCrystals.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/ShiftCrystals.tsx) (68 lines, 2,298 bytes)
- [EndTurnButton.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/EndTurnButton.tsx) (66 lines, 2,957 bytes)
- [battlefields/BattlefieldThemeRenderer.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefields/BattlefieldThemeRenderer.tsx) (97 lines, 2,584 bytes)
- [battlefields/FilmStudioBattlefield.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefields/FilmStudioBattlefield.tsx) (398 lines, 18,416 bytes)
- [battlefields/RentalCentreBattlefield.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefields/RentalCentreBattlefield.tsx) (356 lines, 17,047 bytes)
- [battlefields/ChristmasFantasyBattlefield.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefields/ChristmasFantasyBattlefield.tsx) (356 lines, 16,392 bytes)

### 2.4 3D Battlefield Subsystem (`src/ui/components/battlefield3d/`)
- [index.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/index.ts) (16 lines, 779 bytes)
- [Battlefield3DCanvas.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/Battlefield3DCanvas.tsx) (571 lines, 21,122 bytes)
- [utils/cardTextureGenerator.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/utils/cardTextureGenerator.ts) (414 lines, 12,708 bytes)
- [MinionPedestal.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/MinionPedestal.tsx) (277 lines, 8,529 bytes)
- [TabletopPlinth.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/TabletopPlinth.tsx) (210 lines, 7,830 bytes)
- [TacticalBaySocket.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/TacticalBaySocket.tsx) (196 lines, 5,935 bytes)
- [Battlefield3DErrorBoundary.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/Battlefield3DErrorBoundary.tsx) (137 lines, 4,814 bytes)
- [qualityManager.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/qualityManager.ts) (135 lines, 3,873 bytes)
- [vfx/DamageBadge3D.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/vfx/DamageBadge3D.tsx) (122 lines, 3,423 bytes)
- [EquipmentBadge.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/EquipmentBadge.tsx) (94 lines, 2,445 bytes)
- [CameraRig.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/CameraRig.tsx) (93 lines, 3,531 bytes)
- [adapters/useBattlefield3DState.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/adapters/useBattlefield3DState.ts) (89 lines, 3,367 bytes)
- [adapters/actionBridge3D.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/adapters/actionBridge3D.ts) (49 lines, 1,970 bytes)
- [environments/EnvironmentDiorama.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/environments/EnvironmentDiorama.tsx) (35 lines, 1,121 bytes)
- [environments/SoundstageEnvironment.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/environments/SoundstageEnvironment.tsx) (228 lines, 8,269 bytes)
- [environments/RentalCentreEnvironment.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/environments/RentalCentreEnvironment.tsx) (223 lines, 8,027 bytes)
- [environments/HolidayCentreEnvironment.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/environments/HolidayCentreEnvironment.tsx) (210 lines, 7,614 bytes)
- [props/InteractivePropManager.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/props/InteractivePropManager.tsx) (35 lines, 1,006 bytes)
- [props/SoundstageProps.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/props/SoundstageProps.tsx) (179 lines, 5,944 bytes)
- [props/RentalProps.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/props/RentalProps.tsx) (168 lines, 5,457 bytes)
- [props/HolidayProps.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/props/HolidayProps.tsx) (192 lines, 6,229 bytes)
- `src/ui/components/battlefield3d/tests/gate4a_foundation.test.ts` through `gate4b6_performance_responsiveness.test.ts` (7 test suites, 1,127 lines, 44,922 bytes)

### 2.5 Archive Bridge, Engine & Regression Tests (`src/ui/archive/`, `src/engine/`)
- [src/ui/archive/matchBridge.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/matchBridge.ts) (1,885 lines, 69,041 bytes)
- [src/ui/archive/storage.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/storage.ts) (2,509 lines, 93,864 bytes)
- [src/ui/archive/aiOpponent.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiOpponent.ts) (1,404 lines, 59,887 bytes)
- [src/ui/archive/aiDeckBuilder.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiDeckBuilder.ts) (865 lines, 27,407 bytes)
- [src/ui/archive/savedDeckService.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/savedDeckService.ts) (636 lines, 21,190 bytes)
- [src/ui/archive/cardBridge.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardBridge.ts) (575 lines, 21,783 bytes)
- [src/ui/archive/cardCompatibilityValidator.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/cardCompatibilityValidator.ts) (452 lines, 16,306 bytes)
- [src/ui/archive/aiMetadataService.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiMetadataService.ts) (123 lines, 4,393 bytes)
- [src/ui/archive/tests/stage4b_remediation.test.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/tests/stage4b_remediation.test.ts) (386 lines, 15,710 bytes)
- [src/ui/archive/tests/gameplay_stability_remediation.test.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/tests/gameplay_stability_remediation.test.ts) (420 lines, 17,050 bytes)
- `src/engine/*.ts` (11 files totaling 10,188 lines, 385,466 bytes)

---

## 3. METHODS USED

1. **Deterministic File & Bundle Measurement:** Executed `wc -l -c`, `ls -la`, and `gzip -c | wc -c` on `dist/assets/` and all TypeScript/TSX/CSS source files to obtain exact raw and compressed byte sizes and line counts.
2. **Static Import Graph & Bundle Chunk Inspection:** Inspected `import` statements across `src/App.tsx`, `src/ui/screens/BattlefieldScreen.tsx`, and `src/ui/components/battlefield3d/**` alongside symbol occurrences (`WebGLRenderer`, `MeshStandardMaterial`, `@react-three`, `GoogleGenAI`) inside `dist/assets/index-89OZF_bg.js` and `dist/assets/web-CVcSNKK7.js`.
3. **React Hook & Render-Boundary Static Tracing:** Enumerated every `useState`, `useEffect`, `useMemo`, `useRef`, and `React.memo` boundary in `BattlefieldScreen.tsx` and child components, tracing prop reference stability across parent re-renders.
4. **WebGL Resource Lifecycle & Disposal Audit:** Traced every `new THREE.CanvasTexture`, `new THREE.MeshStandardMaterial`, `document.createElement('canvas')`, and `new Image()` across `battlefield3d/` to verify cache bounds and `.dispose()` cleanup hooks.
5. **Cross-Reference with Stage 7 Gate 1 Telemetry & Regression Guards:** Reconciled current Stage 8 source code against [STAGE_7_GATE_1_DIAGNOSIS_AND_RECOMMENDATION.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE_7_GATE_1_DIAGNOSIS_AND_RECOMMENDATION.md) and [STAGE_7_FINAL_IMPLEMENTATION_REPORT.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE_7_FINAL_IMPLEMENTATION_REPORT.md) to verify which Stage 7 Gate 1 bottlenecks were resolved in Stage 7 Gate 2 and which remain open. Also audited `fs.readFileSync('src/ui/screens/BattlefieldScreen.tsx')` assertions in the test suite to identify hidden refactoring constraints.

---

## 4. FINDINGS SUPPORTED BY SPECIFIC EVIDENCE (MEASURED METRICS VS. THEORETICAL RISKS)

To adhere strictly to Section 5 of `AGENTS.md`, findings are explicitly separated into ** Section 4A: Measured & Verified Metrics/Facts** and **Section 4B: Theoretical / Workload-Dependent Risks**.

### 4A. Measured & Verified Metrics and Architectural Facts

#### 1. Initial JS/CSS Bundle Sizes (`dist/assets/`) & Code-Splitting Inventory
| Built Asset File | Raw Size (Bytes) | Raw Size (kB) | Gzip Size (Bytes) | Gzip Size (kB) | Primary Contents (Verified via Symbol & Import Graph Analysis) |
| :--- | ---: | ---: | ---: | ---: | :--- |
| `dist/assets/index-89OZF_bg.js` | **1,975,614 B** | **1,975.61 kB** | **495,350 B** | **495.35 kB** | **Single monolithic initial entry bundle:** React 19, `react-dom`, `three` (`0.187.0`), `@react-three/fiber` (`9.8.2`), `lucide-react`, all 7 UI screens, all 3D battlefield components, all archive/storage services, `mock_controller.ts`, and the entire `src/engine/` pure TypeScript engine. |
| `dist/assets/web-CVcSNKK7.js` | **392,106 B** | **392.11 kB** | **71,918 B** | **71.92 kB** | **Only dynamic chunk in the build:** Created solely by `await import('@google/genai')` at [aiMetadataService.ts:47](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiMetadataService.ts#L47). Never loaded unless Gemini AI scan cataloging is invoked. |
| `dist/assets/index-CCi1uZIq.css` | **231,142 B** | **231.14 kB** | **29,116 B** | **29.12 kB** | Tailwind v4 utility classes + 1,772 lines (48,682 bytes) of custom CSS rules and keyframes from [src/index.css](file:///Users/stevensm/antigravity/Booking-Wars/src/index.css). |
| `dist/index.html` | **1,000 B** | **1.00 kB** | — | — | Entry HTML loading `/assets/index-89OZF_bg.js` and `/assets/index-CCi1uZIq.css`. |

- **Vite Configuration Fact:** [vite.config.ts:6-21](file:///Users/stevensm/antigravity/Booking-Wars/vite.config.ts#L6-L21) defines zero `build.rollupOptions.output.manualChunks`.
- **Unused Dependencies in `package.json`:** Across all files in `src/`, the following `dependencies` listed in [package.json:16-31](file:///Users/stevensm/antigravity/Booking-Wars/package.json#L16-L31) have **0 imports**:
  - `@react-three/drei` (`^10.7.9`) — **0 imports in `src/`** (tree-shaken out of `dist/`, adds `node_modules` footprint only).
  - `motion` (`^12.23.24`) — **0 imports in `src/`**.
  - `express` (`^4.21.2`) and `dotenv` (`^17.2.3`) — **0 imports in `src/`**.

#### 2. Eager 3D Import Graph into the Default 2D Bundle
- **Measured Fact:** Even though Stage 7 Decision A changed the default battlefield view mode to `'2D'` ([BattlefieldScreen.tsx:138-141](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L138-L141)) and the application boots onto `MAIN_MENU` ([App.tsx:30](file:///Users/stevensm/antigravity/Booking-Wars/src/App.tsx#L30)), **100% of `three`, `@react-three/fiber`, and `src/ui/components/battlefield3d/` (18 production files, 3,349 lines, 114,782 bytes of source + Three.js engine) is eagerly downloaded, parsed, and executed on initial page load.**
- **Exact Static Import Chain:**
  1. [src/App.tsx:20-26](file:///Users/stevensm/antigravity/Booking-Wars/src/App.tsx#L20-L26) statically imports all 7 screens (`BattlefieldScreen`, `MainMenuScreen`, `DeckBuilderScreen`, `CardCollectionScreen`, `CardArchiveScreen`, `SettingsScreen`, `CommandCenterScreen`).
  2. [src/ui/screens/BattlefieldScreen.tsx:60](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L60) statically imports from the barrel file:
     ```ts
     import { Battlefield3DErrorBoundary, Battlefield3DCanvas, createActionBridge3D } from '../components/battlefield3d';
     ```
  3. [src/ui/components/battlefield3d/index.ts:6-16](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/index.ts#L6-L16) statically re-exports `Battlefield3DCanvas`, `CameraRig`, `TabletopPlinth`, `MinionPedestal`, `EquipmentBadge`, `TacticalBaySocket`, `useBattlefield3DState`, and `createActionBridge3D`.
  4. [Battlefield3DCanvas.tsx:17-18](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/Battlefield3DCanvas.tsx#L17-L18) and 11 sibling 3D files statically import `import * as THREE from 'three'` and `import { Canvas, useFrame } from '@react-three/fiber'`.
- **Measured Side Effect at Module Evaluation Time:** Because [MinionPedestal.tsx:18-78](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/MinionPedestal.tsx#L18-L78) instantiates **13 module-scope `new THREE.MeshStandardMaterial(...)` objects** and [qualityManager.ts:135](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/qualityManager.ts#L135) instantiates `new QualityManager('HIGH')` at import time, Three.js material and color classes are instantiated in memory as soon as `MainMenuScreen` loads, even if the user never opens a match or never clicks `3D ARENA`.

#### 3. `BattlefieldScreen.tsx` Monolith Metrics & Coupling Inventory
- **Exact File Size:** **2,775 lines**, **134,558 bytes** (~134.6 kB) in a single React component file ([src/ui/screens/BattlefieldScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx)).
- **Measured Hook Inventory inside `BattlefieldScreen`:**
  - **`28` `useState` hooks:**
    1. `clientSettings` (`L132`)
    2. `viewMode` (`L138`)
    3. `showDevControls` (`L145`)
    4. `themeOverride` (`L154`)
    5. `inspectedCard` (`L177`)
    6. `selectedHandCardId` (`L178`)
    7. `selectedAttackerSlot` (`L179`)
    8. `hoveredCard` (`L180`)
    9. `dragOverSlotIndex` (`L181`)
    10. `isExecutingAIAction` (`L182`)
    11. `aiSchedulerTick` (`L198`)
    12. `aiStallWarning` (`L199`)
    13. `isAimingAttack` (`L568`)
    14. `arrowStart` (`L569`)
    15. `arrowEnd` (`L570`)
    16. `isOverValidTarget` (`L571`)
    17. `animatingAttackerSlot` (`L574`)
    18. `impactedSlotKey` (`L575`)
    19. `damagePopups` (`L576`)
    20. `feedbackMessage` (`L577`)
    21. `phaseBannerText` (`L578`)
    22. `showCombatLog` (`L579` — **dead state**: setter `setShowCombatLog` is never called anywhere in the file!)
    23. `showSimDrawer` (`L580`)
    24. `damagedSlotKeys` (`L583`)
    25. `defeatedMinions` (`L584`)
    26. `opponentMoraleReaction` (`L585`)
    27. `playerMoraleReaction` (`L586`)
    28. `isBoardShuddering` (`L589`), `impactBurst` (`L590`), `authorizedCardEffect` (`L591`), `recentlySummonedSlot` (`L594`) — *(Note: 31 total `useState` declarations across lines 132–594!)*
  - **`8` `useEffect` hooks:** Settings subscription (`L133`), `window.__BW_SET_THEME__` (`L157`), backtick debug hotkey (`L166`), `Escape` selection clear (`L185`), AI turn reset (`L205`), 328-line AI turn & combat choreographer (`L218-565`), 116-line diff-based damage/defeat/morale animation detector (`L602-717`), and window pointer-aiming tracker (`L748-804`).
  - **`2` `useMemo` hooks:** `unplayableHandCardIds` (`L1202-1252`) and `actionBridge` (`L1291-1376`).
  - **`9` `useRef` hooks:** `intentional2DToggleRef` (`L142`), `aiTimerRef` (`L200`), `isExecutingAIRef` (`L201`), `aiConsecutiveFailuresRef` (`L202`), `aiTurnActionsCountRef` (`L203`), `containerRef` (`L596`), `attackerSlotRefs` (`L597` — written at `L1746` but never read!), `lastAttackTimestampRef` (`L598`), and `prevStateRef` (`L599`).
- **Dead Imports & Unused Variables in `BattlefieldScreen.tsx`:**
  - [BattlefieldScreen.tsx:50-54](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L50-L54) imports `IntakeDockDiorama`, `AuditVaultDiorama`, `TechDeskDiorama`, and `DispatchBayDiorama` from `BattlefieldDioramas.tsx`, but never renders them directly (they were superseded by `BattlefieldCornerProp`).
  - [BattlefieldScreen.tsx:48](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L48) imports `CardView` directly, but never renders `<CardView>` inside `BattlefieldScreen.tsx` (cards are rendered by `HandFan`, `BoardMinionTile`, and `CardInspectorModal`).
  - [BattlefieldScreen.tsx:101-112](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L101-L112) defines `isWebGLAvailable()`, which is never called anywhere in the file.
  - Multiple Lucide icons imported at `L18-38` (`Swords`, `Shield`, `ChevronRight`, `Layers`, `ScrollText`, `Check`, `X`, `Play`, `Info`, `Compass`) are unused in `BattlefieldScreen.tsx`.

#### 4. Codebase Size Distribution (Top 10 Largest Production Source Files)
| Rank | File Path | Lines | Bytes | Subsystem |
| :---: | :--- | ---: | ---: | :--- |
| 1 | [src/engine/abilities.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/abilities.ts) | 2,918 | 116,932 B | Core Game Engine |
| 2 | [src/ui/screens/BattlefieldScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx) | 2,775 | 134,558 B | UI Screen |
| 3 | [src/ui/archive/storage.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/storage.ts) | 2,509 | 93,864 B | Archive / IndexedDB |
| 4 | [src/ui/archive/matchBridge.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/matchBridge.ts) | 1,885 | 69,041 B | Engine-to-UI Bridge |
| 5 | [src/index.css](file:///Users/stevensm/antigravity/Booking-Wars/src/index.css) | 1,772 | 48,682 B | Global Stylesheet |
| 6 | [src/engine/turn_manager.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/turn_manager.ts) | 1,624 | 68,956 B | Core Game Engine |
| 7 | [src/ui/mock_controller.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/mock_controller.ts) | 1,522 | 51,988 B | Card Library & Demo Controller |
| 8 | [src/engine/state.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/state.ts) | 1,520 | 54,299 B | Core Game Engine |
| 9 | [src/ui/screens/CommandCenterScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/CommandCenterScreen.tsx) | 1,452 | 81,214 B | UI Screen (Rules/Specs) |
| 10 | [src/ui/archive/aiOpponent.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiOpponent.ts) | 1,404 | 59,887 B | AI Decision Engine |

#### 5. 3D Texture, Material, and Geometry Lifecycle: Stage 7 Gate 2 Fixes vs. Remaining Leaks
Comparing [STAGE_7_GATE_1_DIAGNOSIS_AND_RECOMMENDATION.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE_7_GATE_1_DIAGNOSIS_AND_RECOMMENDATION.md) against current Stage 8 source code confirms that **Stage 7 Gate 2 successfully resolved the worst per-frame 3D bottlenecks**, while **4 specific texture/material/geometry disposal gaps remain**:

- **Verified Resolved in Stage 7 Gate 2:**
  1. `minionTextureCache` in [cardTextureGenerator.ts:25-98](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/utils/cardTextureGenerator.ts#L25-L98) is now keyed by `card.id` (reusing a single 512×768 `<canvas>` per minion and redrawing in place when `signature` changes) and exposes `disposeMinionTexture(cardId)` called on `MinionPedestal` unmount ([MinionPedestal.tsx:148-151](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/MinionPedestal.tsx#L148-L151)).
  2. `MinionPedestal.tsx:18-78` moved its 13 static materials (`SHARED_PLAYER_CHASSIS_MAT`, `SHARED_DEPT_FRAME_MATS`, etc.) to module scope and disposes `cardFaceMaterial` on unmount (`L141-145`).
  3. `DamageBadge3D.tsx:20-40` bounds `damageBadgeTextureCache` to a maximum of 64 entries and calls `.dispose()` on the evicted oldest texture (`L36`).
  4. `QualityManager` ([qualityManager.ts:88-118](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/qualityManager.ts#L88-L118)) now uses `hasSteppedDown = true` to lock out auto-step-up after a degradation event, eliminating the 3-second shader-recompile freeze loop.
  5. `CameraRig.tsx:66-68` early-returns when stationary (`dx, dy, dz < 0.001`), and `SceneTelemetry` ([Battlefield3DCanvas.tsx:96-101](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/Battlefield3DCanvas.tsx#L96-L101)) uses a fixed 1,000-element circular buffer instead of `Array.shift()`.

- **Verified Remaining 3D Resource & Disposal Gaps (Measured in Source Code):**
  1. **Unbounded `equipmentTextureCache` & `imageElementCache` with Zero Disposal ([cardTextureGenerator.ts:15-16, 324-414](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/utils/cardTextureGenerator.ts#L15-L16)):** Unlike `minionTextureCache`, `equipmentTextureCache` (storing 256×256 `THREE.CanvasTexture` instances keyed by `eq_${item.id}_${item.name}_${atk}_${hp}`) has **no disposal function and no size cap**, and `imageElementCache` (`Map<string, HTMLImageElement>`) is never cleared when matches end and `blob:` artwork URLs are revoked. Furthermore, lines `307` and `401` attach anonymous `cachedImg.addEventListener('load', () => ...)` listeners without `{ once: true }` or cleanup.
  2. **Duplicate Image Loading & No `dispose()` in [EquipmentBadge.tsx:39-58](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/EquipmentBadge.tsx#L39-L58):** `EquipmentBadge` allocates `new THREE.MeshStandardMaterial` instances inside `useMemo([texture])` for `brassRim` and `face`, **never calls `.dispose()` on unmount**, and is not wrapped in `React.memo`.
  3. **Per-Component `useMemo` Material Allocations Without `.dispose()` on Unmount:**
     - [TabletopPlinth.tsx:62-104](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/TabletopPlinth.tsx#L62-L104): Allocates 8 `THREE.MeshStandardMaterial` instances (4 of which — `bayEmpty`, `bayOccupied`, `bayHovered`, `baySelected` at `L83-103` — are **completely unused dead materials** in `TabletopPlinth.tsx`!) with no unmount `.dispose()`.
     - [TacticalBaySocket.tsx:52-91](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/TacticalBaySocket.tsx#L52-L91): Allocates **6 `THREE.MeshStandardMaterial` instances per bay** (60 to 120 material instances across 10–20 bays) instead of sharing them at module scope like `MinionPedestal.tsx`, with no unmount `.dispose()`.
     - [DamageBadge3D.tsx:81-102](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/vfx/DamageBadge3D.tsx#L81-L102): Allocates 3 materials (`backing`, `rim`, `labelFace`) every time a damage popup spawns (1.4s lifetime) and **never disposes those materials** when the popup unmounts 1.4s later.
     - `SoundstageEnvironment.tsx:18-83` (12 materials), `RentalCentreEnvironment.tsx:18-89` (13 materials), `HolidayCentreEnvironment.tsx:17-75` (15 materials), `SoundstageProps.tsx:29-80` (10 materials), `RentalProps.tsx:29-66` (7 materials), and `HolidayProps.tsx:29-72` (9 materials) allocate 66 total `THREE.Material` instances in component `useMemo` hooks without unmount `.dispose()` cleanup when switching themes or toggling `3D -> 2D`.
  4. **WebGL Context Event Listener Cleanup on `<Canvas>` Unmount ([Battlefield3DCanvas.tsx:457-480](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/Battlefield3DCanvas.tsx#L457-L480)):** `onCreated` registers `dom.addEventListener('webglcontextlost', handleLost)` and `dom.addEventListener('webglcontextrestored', handleRestored)` on the canvas DOM element, relying on `isUnmountingRef.current` to ignore events after unmount rather than calling `removeEventListener` during unmount.

---

### 4B. Theoretical & Workload-Dependent Performance Risks

#### 1. React Re-Render Cascades inside `BattlefieldScreen.tsx`
- **Mechanism (Verified in Source, Impact is Workload-Dependent):**
  - Although `BoardMinionTile`, `HandFan`, `HeroPortrait`, `QueueConveyor`, and `Battlefield3DCanvas` are wrapped in `React.memo`, **their memoization is defeated on every `BattlefieldScreen` render** because `BattlefieldScreen.tsx` passes un-memoized inline arrow functions to their callback props:
    - `BoardMinionTile` receives inline `onInspect={() => setInspectedCard(displayMinion)}` (`L1574, L1916`) and `onPointerDownAttack={(e) => handleStartAttackAim(slot.slotIndex, e)}` (`L1915`).
    - `HandFan` receives inline `onSelectCard`, `onInspectCard`, and `onDragStart` closures (`L2513-2520`) plus `unplayableCardIds` (a new `Set` instance created whenever `hand`, `battlefield`, or `queue` references change at `L1202-1252`).
    - `QueueConveyor` receives inline `onResolvePendingDecision`, `onInspectCard`, `onQueueSelectedCard`, and `onDropCardToQueue` closures (`L1610-1625`, `L2360-2375`).
    - `Battlefield3DCanvas` receives inline `onCardDrop`, `onInspectEquipment`, and `onContextLost` closures (`L2292-2304`), and inside `Battlefield3DCanvas`, neither `TabletopPlinth`, `TacticalBaySocket`, `MinionPedestal`, `EquipmentBadge`, `EnvironmentDiorama`, nor `InteractivePropManager` is wrapped in `React.memo`.
  - **High-Frequency Triggers:**
    1. **Aiming an Attack (`isAimingAttack === true`, [BattlefieldScreen.tsx:751-769](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L751-L769)):** The window `pointermove` listener calls `setArrowEnd({ x: e.clientX, y: e.clientY })` and `document.elementFromPoint(e.clientX, e.clientY)` on every mouse movement (60–120 Hz). Every pointer move re-renders the entire 2,775-line `BattlefieldScreen` and all un-memoized/broken-memo child subtrees.
    2. **Hovering Board Minions (`onMouseEnter` / `onMouseLeave`, `L1509, L1832`):** Calls `setHoveredCard(displayMinion)`, re-rendering `BattlefieldScreen` even on viewports `< 1536px` (`2xl`) where the floating `activeFocusCard` dock (`L2409`, `hidden 2xl:flex`) is completely hidden!
    3. **Dragging a Hand Card Over Bays (`onDragOver`, [BattlefieldScreen.tsx:1817-1821](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L1817-L1821)):** Calls `setDragOverSlotIndex(slot.slotIndex)` repeatedly while hovering over a bay without checking `if (dragOverSlotIndex !== slot.slotIndex)` (unlike `Battlefield3DCanvas.tsx:407`, which does check inequality).

#### 2. Un-Tracked `setTimeout` Chains in `BattlefieldScreen.tsx`
- **Mechanism:** `BattlefieldScreen.tsx` contains **26 `setTimeout` calls** across combat strike choreography (`L420-502`, `L916-960`, `L1028-1042`), damage/defeat reactions (`L626-714`), summon rings (`L322, L1121`), toasts (`L729`), damage popups (`L742`), and phase banners (`L1286`). Only `aiTimerRef` (`L200`) is stored in a ref and cleared on unmount (`L541-546`). The remaining 25 `setTimeout` callbacks are not tracked or cleared if the user clicks `Reset Demo` or navigates back to `MainMenuScreen` mid-animation. While React 19 safely no-ops state updates on unmounted components, rapid match reset (`onResetDemo`) within a 650ms attack window can allow a stale timer from the previous match to clear `animatingAttackerSlot` or `feedbackMessage` in the new match.

#### 3. Full `convertEngineToVisualState` Reconstruction on Every Action ([matchBridge.ts:350-931](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/matchBridge.ts#L350-L931))
- **Mechanism:** Every engine action (`playCard`, `executeAttack`, `advancePhase`, `resolvePendingDecision`, `queueCard`) invokes `this.syncVisualState()` (`matchBridge.ts:1124`), which runs the 581-line `convertEngineToVisualState` function. This allocates fresh `GameViewCard` objects for every card in both players' hands, battlefields, active policies, and queue tickets on every state transition. Because the total number of active cards in hand + board + queue is bounded (`<= 42` cards), the CPU execution time per action is sub-millisecond, but creating new object references for unchanged cards prevents downstream `React.memo` components from skipping renders via shallow prop comparison.

---

## 5. CONFIRMED ISSUES

| ID | Severity | Subsystem / File : Lines | Confirmed Issue Summary & Concrete Evidence |
| :--- | :---: | :--- | :--- |
| **TD-1** | **HIGH** | **Bundle / Build** [BattlefieldScreen.tsx:60](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L60), [App.tsx:20-26](file:///Users/stevensm/antigravity/Booking-Wars/src/App.tsx#L20-L26), `dist/assets/index-89OZF_bg.js` | **Eager 3D Engine & All-Screen Bundling (1.98 MB Raw / 495.35 kB Gzip Single Entry Chunk):** `BattlefieldScreen.tsx` statically imports `Battlefield3DCanvas` from `../components/battlefield3d`, and `App.tsx` statically imports all 7 screens. As a result, `three` (`0.187.0`), `@react-three/fiber` (`9.8.2`), and all 18 `battlefield3d` modules are bundled into the initial 1,975,614-byte JS chunk and evaluated on boot—even though `MAIN_MENU` is the initial screen and `2D` is the default battlefield mode. |
| **TD-2** | **HIGH** | **Architecture** [BattlefieldScreen.tsx:1-2775](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L1-L2775) | **2,775-Line / 134.6 kB Monolithic `BattlefieldScreen.tsx` with 31 `useState` Hooks:** Combines 8 distinct responsibilities in one component: (1) AI turn scheduler & failure recovery (`L198-565`), (2) state-diff damage/defeat/morale animation detector (`L582-717`), (3) pointer attack-aiming & SVG bezier arrow coordinates (`L568-571, 748-804`), (4) combat strike & damage popup choreographer (`L807-1043`), (5) card play/equip/spell/queue handlers (`L1046-1263`), (6) 3D action bridge & developer diagnostics drawer (`L1291-1376, 2119-2215`), (7) 2D battlefield mat renderer (`L1381-1941`), and (8) Victory/Defeat & Sim utility modals (`L2553-2772`). |
| **TD-3** | **MEDIUM** | **3D Memory / GPU** [cardTextureGenerator.ts:15-16, 324-414](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/utils/cardTextureGenerator.ts#L15-L16), [DamageBadge3D.tsx:81-102](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/vfx/DamageBadge3D.tsx#L81-L102), [TacticalBaySocket.tsx:52-91](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/TacticalBaySocket.tsx#L52-L91), [EquipmentBadge.tsx:39-58](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/EquipmentBadge.tsx#L39-L58) | **Incomplete Three.js Material & Equipment Texture Disposal:** While Stage 7 Gate 2 fixed `minionTextureCache` and `MinionPedestal` static materials, (a) `equipmentTextureCache` and `imageElementCache` have no eviction or `.dispose()` function, (b) `DamageBadge3D` allocates 3 new `THREE.Material` instances per damage popup without disposing them on unmount, (c) `TacticalBaySocket` allocates 6 materials per bay instance instead of sharing module-scope materials, and (d) `TabletopPlinth.tsx:83-103` allocates 4 unused dead `MeshStandardMaterial` objects (`bayEmpty`, `bayOccupied`, `bayHovered`, `baySelected`). |
| **TD-4** | **MEDIUM** | **Main-Thread / React** [BattlefieldScreen.tsx:751-769, 1509, 1574, 1915, 2292, 2513](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L751-L769) | **Defeated `React.memo` Boundaries & High-Frequency Pointer Re-Renders:** `BoardMinionTile`, `HandFan`, `HeroPortrait`, `QueueConveyor`, and `Battlefield3DCanvas` are wrapped in `React.memo`, but `BattlefieldScreen` passes inline arrow closures (`onInspect`, `onPointerDownAttack`, `onSelectCard`, `onCardDrop`, etc.) on every render. During drag-to-attack aiming (`pointermove` at 60–120 Hz) or minion hover (`setHoveredCard`), the entire `BattlefieldScreen` and its child trees re-render on every event. |
| **TD-5** | **MEDIUM** | **Architecture** [matchBridge.ts:1-1885](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/matchBridge.ts#L1-L1885) | **1,885-Line / 69.0 kB Multi-Responsibility `matchBridge.ts`:** Combines 6 distinct subsystems in one file: (1) Match manifest & diagnostic types (`L63-137`), (2) tournament roster validator `validateRosterForMatch` (`L152-290`), (3) default Maya Compliance roster generator (`L301-340`), (4) 581-line engine-to-UI view mapper `convertEngineToVisualState` (`L350-931`), (5) stateful `LiveGameController` class (`L937-1783`), and (6) UI launch concurrency helper `executeAppLaunchMatch` (`L1789-1885`). |
| **TD-6** | **LOW** | **Dead Code & Unused Dependencies** [BattlefieldScreen.tsx:18-54, 101-112, 579, 597](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L18-L54), [package.json:18, 23-24, 26](file:///Users/stevensm/antigravity/Booking-Wars/package.json#L18) | **Dead State/Imports in `BattlefieldScreen.tsx` & Unused Packages in `package.json`:** `BattlefieldScreen.tsx` contains unused `isWebGLAvailable` (`L101`), dead `showCombatLog` state (`L579`), unread `attackerSlotRefs` (`L597`), unused `BattlefieldDioramas` and `CardView` imports (`L48-54`), and 10 unused Lucide icon imports. `package.json` lists `@react-three/drei`, `motion`, `express`, and `dotenv` with 0 imports in `src/`. |
| **TD-7** | **LOW** | **Test Coupled to Source Strings** [stage4b_remediation.test.ts:78-226](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/tests/stage4b_remediation.test.ts#L78-L226), [gameplay_stability_remediation.test.ts:326-417](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/tests/gameplay_stability_remediation.test.ts#L326-L417), [gate4a_foundation.test.ts:308-324](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/tests/gate4a_foundation.test.ts#L308-L324) | **Static Source-String & Synchronous SSR Tests Constrain Naive Refactoring:** 12 tests in `stage4b_remediation.test.ts` and `gameplay_stability_remediation.test.ts` run `fs.readFileSync('src/ui/screens/BattlefieldScreen.tsx')` and assert exact substring literals inside `BattlefieldScreen.tsx`. Additionally, `gate4a_foundation.test.ts:308` uses synchronous `ReactDOMServer.renderToStaticMarkup(<BattlefieldScreen initialViewMode="3D" />)` and asserts `'battlefield-3d-canvas'` is present synchronously, which would fail if `Battlefield3DCanvas` were naively wrapped in `React.lazy` without putting `data-testid="battlefield-3d-canvas"` on the outer wrapper/Suspense container. |

---

## 6. SUSPECTED ISSUES

1. **Stale Animation Timer Overlap on Rapid Match Reset (`BattlefieldScreen.tsx`):**
   - *Evidence:* 25 of the 26 `setTimeout` calls in `BattlefieldScreen.tsx` (such as the 240ms, 420ms, and 650ms combat choreography timers at `L916-960` and the 700ms `recentlySummonedSlot` timer at `L322, L1121`) do not store timer IDs in a ref array and are not cleared when `state.matchId` changes (`L612`).
   - *Suspected Impact:* If a player or automated test triggers `onResetDemo()` or `onStartFreshMatch()` within 650ms of declaring an attack, the pending timeout callback will fire during the new match and prematurely clear `animatingAttackerSlot`, `isBoardShuddering`, or `feedbackMessage`.
2. **Duplicate `HTMLImageElement` Listeners When Multiple Cards Share an Artwork URL Before Load Completion ([cardTextureGenerator.ts:307, 401](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/utils/cardTextureGenerator.ts#L307)):**
   - *Evidence:* When an image is present in `imageElementCache` and already `complete`, `drawMinion(cachedImg)` runs synchronously (`L304-305`). If a minion's stats change while the image is still in flight (`!cachedImg.complete`), `cachedImg.addEventListener('load', () => drawMinion(cachedImg))` (`L307`) registers an additional listener on the same `HTMLImageElement` without `{ once: true }`, causing redundant canvas redraws when the image finishes loading.
3. **High-DPI Integrated GPU Fill-Rate Pressure from Overlapping Full-Screen CSS Backdrop Blurs & Radial Gradients:**
   - *Evidence:* `BattlefieldScreen.tsx` layers `.hearthstone-wood-table`, `.booking-centre-room`, `.board-spotlight`, and multiple `backdrop-blur-md` / `backdrop-blur-xl` banners (`L2027, 2121, 2409, 2613, 2623`) with large blur shadows (`shadow-[0_0_50px_...]`). On 4K / Retina displays with integrated GPUs, full-viewport CSS backdrop filters combined with 60–120 Hz `pointermove` re-renders can increase compositor frame times during drag-aiming.

---

## 7. UNKNOWNS

1. **Exact Real-World GPU VRAM Delta Across 20+ Consecutive 3D Matches:**
   - Because this investigation was strictly read-only with zero browser launches permitted, live Chrome DevTools Memory heap/GPU VRAM profiling across 20+ consecutive 3D matches was not executed. While `minionTextureCache` and `damageBadgeTextureCache` are bounded/disposed, the exact cumulative VRAM retention from un-disposed `DamageBadge3D`, `TacticalBaySocket`, and `EnvironmentDiorama` materials across repeated 2D/3D toggles remains unmeasured in a live GPU process.
2. **Exact Rollup Tree-Shaking Savings of Splitting `three` vs. `battlefield3d`:**
   - Without running an exploratory build with modified imports (prohibited in this read-only audit), the exact byte split of the 1,975.61 kB `index-89OZF_bg.js` bundle between `three` + `@react-three/fiber` (typically ~1,050–1,200 kB minified / ~280–320 kB gzip) versus application code + React + Lucide (~750–900 kB minified / ~175–215 kB gzip) is estimated from standard package weights rather than measured from a split build output.

---

## 8. RECOMMENDED FUTURE ACTIONS (PHASED SAFE MODULARIZATION & LAZY-LOADING PLAN — DO NOT IMPLEMENT)

> [!IMPORTANT]
> The following 4-phase engineering plan is designed for a future authorized stage. It preserves 100% backward compatibility with all **1,129 existing automated tests** (including the static `fs.readFileSync` assertions in `stage4b_remediation.test.ts` and `gameplay_stability_remediation.test.ts` and the SSR test in `gate4a_foundation.test.ts`) and requires **zero `package.json` changes**.

### Phase 1: Safe 3D Lazy-Loading & Route-Level Code Splitting (Highest Immediate Bundle Impact)
1. **Decouple `createActionBridge3D` from the 3D Barrel Import in `BattlefieldScreen.tsx`:**
   - Import `createActionBridge3D` directly from `../components/battlefield3d/adapters/actionBridge3D` (which is pure TypeScript with zero `three` or `@react-three/fiber` imports) and `Battlefield3DErrorBoundary` from `../components/battlefield3d/Battlefield3DErrorBoundary` (which only imports `react` and `lucide-react`).
2. **Lazy-Load `Battlefield3DCanvas` via `React.lazy` + `Suspense`:**
   - Replace the static `Battlefield3DCanvas` import in `BattlefieldScreen.tsx` with:
     ```tsx
     const LazyBattlefield3DCanvas = React.lazy(() =>
       import('../components/battlefield3d/Battlefield3DCanvas').then((m) => ({ default: m.Battlefield3DCanvas }))
     );
     ```
   - **Critical Test-Compatibility Guard (`gate4a_foundation.test.ts:308-324`):** Because Test 5.2 in `gate4a_foundation.test.ts` renders `<BattlefieldScreen initialViewMode="3D" />` via synchronous `ReactDOMServer.renderToStaticMarkup` and asserts `markup.includes('battlefield-3d-canvas')`, place `data-testid="battlefield-3d-canvas"` on the outer 3D container `<div>` inside `BattlefieldScreen.tsx:2281` (or on the `<Suspense fallback={<div data-testid="battlefield-3d-canvas" ... />}>` placeholder) so synchronous SSR markup tests pass 100% while deferring the ~1.1 MB Three.js / R3F chunk until `viewMode === '3D'` is actually requested in the browser.
3. **Lazy-Load Non-Default Secondary Screens in `App.tsx`:**
   - Wrap `CommandCenterScreen` (81.2 kB source), `DeckBuilderScreen` (41.8 kB), `CardArchiveScreen` (41.9 kB), `CardCollectionScreen` (22.0 kB), and `SettingsScreen` (10.8 kB) in `React.lazy` + `<Suspense>` in `App.tsx` so initial boot onto `MAIN_MENU` -> `2D BATTLEFIELD` only downloads core gameplay code.

### Phase 2: Main-Thread Re-Render Isolation & Timer Cleanup in `BattlefieldScreen.tsx`
1. **Isolate High-Frequency Pointer Aiming (`TargetingArrow`) into a Self-Contained Overlay Component:**
   - Move `arrowEnd` and the window `pointermove` listener (`BattlefieldScreen.tsx:748-804`) into a dedicated `<AttackAimingOverlay>` component. When the player drags to aim an attack at 60–120 Hz, only the lightweight SVG `<TargetingArrow>` will re-render instead of the entire 2,775-line `BattlefieldScreen`.
2. **Guard `setHoveredCard` and `setDragOverSlotIndex` Against Redundant Renders:**
   - Only update `dragOverSlotIndex` when `dragOverSlotIndex !== slot.slotIndex` (`BattlefieldScreen.tsx:1820`).
   - Stabilize callback props passed to `BoardMinionTile`, `HandFan`, `HeroPortrait`, `QueueConveyor`, and `Battlefield3DCanvas` using `useCallback` (or stable slot/card ID dispatchers) so their `React.memo` wrappers actually skip re-renders.
3. **Centralize Transient Animation Timers into a Managed Timer Registry:**
   - Replace bare `setTimeout` calls in `BattlefieldScreen.tsx` with a `scheduleAnimationTimeout(fn, delayMs)` helper backed by a `Set<NodeJS.Timeout>` ref that automatically clears all pending timers on component unmount or when `state.matchId` changes.

### Phase 3: Complete 3D GPU Material & Texture Disposal Hygiene
1. **Share Static Materials at Module Scope in `TacticalBaySocket.tsx` and `EquipmentBadge.tsx`:**
   - Hoist the 6 static `MeshStandardMaterial` definitions in `TacticalBaySocket.tsx:52-91` and the `brassRim` material in `EquipmentBadge.tsx:41-45` to module scope (matching `MinionPedestal.tsx:18-78`), eliminating 60–120 redundant material allocations per mount.
   - Remove the 4 unused dead materials (`bayEmpty`, `bayOccupied`, `bayHovered`, `baySelected`) from `TabletopPlinth.tsx:83-103`.
2. **Add ` useEffect` Material Disposal on Unmount to `DamageBadge3D.tsx`, `EquipmentBadge.tsx`, ` environments/*.tsx`, and `props/*.tsx`:**
   - Dispose `backing`, `rim`, and `labelFace` materials when `DamageBadge3D` unmounts after 1.4s.
   - Add a bounded LRU cap (or `clearEquipmentTextureCache()` called on match reset) to `equipmentTextureCache` and `imageElementCache` in `cardTextureGenerator.ts`, and pass `{ once: true }` to `cachedImg.addEventListener('load', ...)` at `L307` and `L401`.
   - Wrap `TabletopPlinth`, `TacticalBaySocket`, `MinionPedestal`, `EquipmentBadge`, `EnvironmentDiorama`, and `InteractivePropManager` in `React.memo`.

### Phase 4: Incremental Modularization of `BattlefieldScreen.tsx` and `matchBridge.ts`
1. **Modularize `BattlefieldScreen.tsx` While Preserving Static Test Invariants:**
   - *Constraint Check:* Before extracting code from `BattlefieldScreen.tsx`, note that `stage4b_remediation.test.ts` and `gameplay_stability_remediation.test.ts` assert the literal presence of 12 strings inside `src/ui/screens/BattlefieldScreen.tsx` (e.g., `handleStartAttackAim`, `cardIdFromDrag || selectedHandCardId`, `This position is already occupied! Choose an open Counter Bay.`, `if (!e.currentTarget.contains(e.relatedTarget as Node))`, `const isAttackAnimating = animatingAttackerSlot !== null;`, `const impactDelay = isAttackAnimating ? 240 : 0;`, `// Staggered counter-strike damage`, `grid grid-cols-5 gap-1 sm:gap-2 md:gap-3 w-full max-w-3xl`, `h-[calc(100vh-53px)] max-h-[calc(100vh-53px)]`, `min-h-[96px] sm:min-h-[110px] md:min-h-[125px] lg:min-h-[135px]`, `240`, `260`, `700`, `750`, `850`).
   - *Safe Extraction Boundaries (Zero Test Breakage):*
     - Extract `VictoryDefeatModal.tsx` (`L2621-2772`, ~152 lines)
     - Extract `SimDiagnosticsDrawer.tsx` (`L2553-2601`, ~50 lines)
     - Extract `Dev3DDiagnosticsDrawer.tsx` (`L2118-2215`, ~98 lines)
     - Extract `PendingDecisionBanner.tsx` (`L2025-2070`, ~46 lines)
     - Extract `useAIOpponentScheduler.ts` (`L198-565`, ~368 lines — keeping the timing constant comment tokens or updating the static test paths in a coordinated stage).
2. **Modularize `matchBridge.ts` (1,885 lines) Behind Re-Exports:**
   - Split `src/ui/archive/matchBridge.ts` into:
     - `rosterValidator.ts` (`validateRosterForMatch`, `STANDARD_COMPLIANCE_ROSTER_SPEC`, `createStandardComplianceRoster`)
     - `visualStateMapper.ts` (`convertEngineToVisualState`)
     - `liveGameController.ts` (`LiveGameController`, `executeAppLaunchMatch`)
   - Keep `matchBridge.ts` as the public barrel re-exporting all types, functions, and `liveGameController` so zero external imports break across the codebase or test suite.

---

## 9. EXPLICIT CONFIRMATION THAT NO EXISTING PROJECT FILES WERE MODIFIED

I explicitly confirm that:
1. **Zero existing source files, configuration files, `package.json`, build configs, or existing `.md` reports were modified, touched, or deleted** during this investigation.
2. **Zero lazy-loading, component refactoring, or dependency changes were implemented.**
3. **Zero Git or GitHub commands were executed, and zero browser instances were launched.**
4. The **sole file created** during this assignment is `/Users/stevensm/antigravity/Booking-Wars/STAGE8_SUBAGENT_TECHNICAL_DEBT_AUDIT.md`.
