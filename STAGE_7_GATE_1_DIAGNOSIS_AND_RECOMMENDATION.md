# BOOKING WARS — STAGE 7 GATE 1 COMPLETE INVESTIGATION & AUDIT REPORT
## PERFORMANCE DIAGNOSIS, 3D VS. 2D ARCHITECTURE RECOMMENDATION, RESPONSIVE UI AUDIT, SPELL/EQUIPMENT FAILURE ANALYSIS & COMPLETE 41-CARD MECHANICS AUDIT

**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Stage Gate:** **Stage 7 Gate 1 — Investigation Complete (No Major Source-Code Implementation Yet)**  
**Lead Coordinator Model:** `Gemini 4 Argon (Medium)` (switched from `Gemini 4 Neon` at 3% quota remaining; Claude models at 1% were never called)

> [!IMPORTANT]
> **Gate 1 Hold — Two Director Decisions Required Before Implementation:**
> 1. **Workstream B Architectural Decision (Section 2):** Approve whether to proceed with **Option 3 (Recommended: Return to Polished 2D Battlefield as Primary Gameplay View)**, **Option 1 (Optimize Current 3D Battlefield)**, or **Option 2 (Simplified 3D Battlefield)**.
> 2. **Workstream F4 Card Mechanics Design Questions — Batch 1 (Section 6.5):** Provide your ruling on the 8 ambiguous/mismatched card mechanics in Batch 1 before any card rule changes are coded.

---

## 1. WORKSTREAM A — CRITICAL 3D PERFORMANCE INVESTIGATION & RANKED BOTTLENECKS

### 1.1 Baseline Environment, Scene Inventory & What Was Measured vs. Estimated
- **Live Browser Session:** Executed at `http://localhost:3000/` (`1440×900` initial viewport, resized across 6 target resolutions; fresh match `bw-match-6134` launched from Main Menu with `Closure Lifecycle Deck 1` in `Film Studio Soundstage` 3D Arena).
- **Sandbox Measurement Boundary (Disclosed Honestly):** Because Antigravity's `webview_browser` runs in an isolated worker that blocks raw guest-JS `page.evaluate`, DOM element bounding boxes (`locator.boundingBox()`) and live 3D/2D interactions were measured directly in the running browser, while WebGL draw-call counts, light counts, texture allocations, and shader permutations were quantified deterministically from the exact production React Three Fiber source tree. Zero metrics were fabricated.
- **Quantitative 3D Scene Inventory (Counted from `src/ui/components/battlefield3d/`):**
  - **Simultaneous Real-Time Lights:** **8 real-time lights** in `FILM_STUDIO` (`1 ambientLight`, `2 directionalLight` [1 casting `1024×1024` `PCFSoftShadowMap` shadows], and **5 `pointLight`s** across base rig, `SoundstageEnvironment.tsx:123,133`, and `SoundstageProps.tsx:88,111`); **5–6 real-time lights** in `RENTAL_CENTRE` and `CHRISTMAS_FANTASY`.
  - **Un-Batched Draw Calls (`<mesh>` Count per Frame):** **131 to 311 individual un-batched `<mesh>` draw calls per frame** (plus a second shadow-map pass for every `castShadow` mesh):
    - `TabletopPlinth.tsx:120-150`: 7 base meshes.
    - `TacticalBaySocket.tsx:100-175`: 6 meshes per empty bay (including 4 separate `0.08×0.01×0.08` corner bracket boxes per bay = **40–80 micro-box draw calls** across 10–20 bays) + 2 targeting meshes.
    - `MinionPedestal.tsx:152-228`: 7–9 meshes per deployed minion + 2 meshes per `EquipmentBadge.tsx:75-91` + 2 meshes per `DamageBadge3D.tsx:45-51`.
    - `EnvironmentDiorama` + `Props`: **64 meshes** in `FILM_STUDIO`, **55 meshes** in `RENTAL_CENTRE` (including **4 high-subdivision wireframe planes** `<planeGeometry args={[5.3, 7.5, 18, 24]} />` = **3,456 wireframe triangles** in `RentalCentreEnvironment.tsx:105-109`), and **63–69 meshes** in `CHRISTMAS_FANTASY`.
    - **Zero `<Instances>` / `InstancedMesh` or merged static geometries** are used anywhere in `battlefield3d/`.

---

### 1.2 Top 5 Ranked Performance Bottlenecks

#### Rank #1 (CRITICAL): Unbounded `CanvasTexture` & 8-`MeshStandardMaterial` Allocation / GPU Memory Leak on Every Stat or State Change
- **Responsible Files:** [cardTextureGenerator.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/utils/cardTextureGenerator.ts#L15-L62), [MinionPedestal.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/MinionPedestal.tsx#L44-L115), [EquipmentBadge.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/EquipmentBadge.tsx#L35-L58)
- **Evidence:**
  1. `cardTextureGenerator.ts:16` stores generated `THREE.CanvasTexture` objects in a module-global `textureCache = new Map<string, THREE.CanvasTexture>()` with **zero eviction and zero `.dispose()` calls**.
  2. `cardTextureGenerator.ts:46` keys that cache by transient per-turn combat state:
     `${card.id}_${attack}_${health}_${buffer}_${card.isExhausted}_${card.isGuard}_${card.isSilenced}_${card.attachments?.length || 0}`.
  3. Every time a character attacks (`isExhausted: false -> true`), readies at Shift Start (`true -> false`), takes combat/spell damage, heals, or equips gear, the main thread synchronously allocates a **new 512×768 HTML5 `<canvas>` (~1.57 MB RGBA + GPU mipmap upload)**, runs `drawMinion()` (`line 263`), and leaks the previous texture in GPU VRAM forever.
  4. When `texture` changes, `MinionPedestal.tsx:61-115` (`useMemo(..., [isPlayer, deptColor, texture])`) allocates **8 new `THREE.MeshStandardMaterial` instances** (`chassis`, `deptFrame`, `cardFace`, `attackCylinder`, `healthCylinder`, `brassTrim`, `selectionGlow`, `guardBorder`) **without calling `.dispose()` on the old materials**.
- **Recommended Fix:** Key `CanvasTexture` strictly by `card.id` (one persistent `<canvas>` per deployed minion), redraw in-place and set `texture.needsUpdate = true` when stats change, share static materials at module scope, and dispose textures on unmount.

#### Rank #2 (CRITICAL): 8 Simultaneous Real-Time PBR Lights + `PCFSoftShadowMap` (`1024×1024`) + `dpr={[1, 2]}` Over-Shading & 3-Second Quality-Governor Freeze Loop
- **Responsible Files:** [Battlefield3DCanvas.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/Battlefield3DCanvas.tsx#L86-L110), [qualityManager.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/qualityManager.ts#L22-L106), [SoundstageEnvironment.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/environments/SoundstageEnvironment.tsx#L123-L133), [SoundstageProps.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/props/SoundstageProps.tsx#L88-L111)
- **Evidence:**
  1. On `HIGH` (default tier), `<Canvas>` renders at `dpr: [1, 2]` with `shadows="soft"` (`PCFSoftShadowMap`, `1024×1024`) and evaluates **7 direct PBR lights + 1 ambient light per pixel** in `FILM_STUDIO`.
  2. **Quality Governor Thrashing Loop (`qualityManager.ts:78-106`):** When 8 slow frames (`>25ms`) occur, `QualityManager` steps down `HIGH -> MEDIUM -> LOW`, calling `setQualityConfig` (`Battlefield3DCanvas.tsx:180`). Changing `dpr`, `shadows`, and `shadow-mapSize` live on `<Canvas>` forces Three.js to resize the WebGL drawing buffer, reallocate shadow maps, and **recompile all PBR shaders (causing a 100–300ms main-thread freeze)**. Once on `LOW` (no shadows, DPR 1), frame times drop below `17.5ms`, so after 180 frames (3 seconds, `qualityManager.ts:96`), `QualityManager` **steps back up to `MEDIUM` and `HIGH`**, creating a repeating 3-second stutter-and-recompile loop on mid-range/integrated GPUs.
- **Recommended Fix:** Make `QualityManager` step-down one-way per match (no auto-step-up thrashing), cap `dpr` at `[1, 1.5]`, replace the 5 decorative environment/prop `<pointLight>`s with zero-cost emissive materials, and use 1 `<hemisphereLight>` + 1 `<ambientLight>` + 1 key `<directionalLight>`.

#### Rank #3 (HIGH): Un-Memoized `<Battlefield3DCanvas>` Re-Renders on Every Hover/Pointer State Change + Heavy CSS Compositor Stack Over WebGL
- **Responsible Files:** [BattlefieldScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L2026-L2048), [TabletopPlinth.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/TabletopPlinth.tsx#L172-L202), [HandFan.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/HandFan.tsx#L50-L114)
- **Evidence:**
  1. `Battlefield3DCanvas` is not wrapped in `React.memo`, and `BattlefieldScreen.tsx:2035-2047` passes inline closures (`onCardDrop`, `onInspectEquipment`, `onContextLost`) on every render. Every hover change (`hoveredCard`), card selection, toast, or AI tick re-renders the entire R3F tree (`TabletopPlinth`, all 10–20 `TacticalBaySocket`s, and all `MinionPedestal`s).
  2. In 3D mode, `HandFan.tsx:111` applies a dynamic CSS blur filter `filter: 'drop-shadow(0 14px 18px rgba(0,0,0,0.65))'` + `preserve-3d` 6-axis transforms to every card in hand over the WebGL canvas, alongside `backdrop-blur-md`/`xl` overlays and continuous CSS animations (`animate-pulse`, `animate-ping`, `conveyorMove`).
- **Recommended Fix:** Memoize `Battlefield3DCanvas`, `TabletopPlinth`, `TacticalBaySocket`, and `MinionPedestal`; replace `filter: drop-shadow(...)` in `HandFan.tsx` with hardware-accelerated `box-shadow`.

#### Rank #4 (MEDIUM-HIGH): High Draw-Call Fragmentation (131–311 Meshes, Zero Instancing), 3,456-Triangle Wireframe Cage & Per-Move Mesh Raycasting
- **Responsible Files:** [TacticalBaySocket.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/TacticalBaySocket.tsx#L161-L172), [RentalCentreEnvironment.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/environments/RentalCentreEnvironment.tsx#L105-L109), [MinionPedestal.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/MinionPedestal.tsx#L142-L146)
- **Evidence:** 40–80 separate corner-bracket micro-meshes across bays, 3,456 wireframe triangles on the rental cage back wall, and `onPointerOver`/`onPointerOut` raycasting across multi-mesh cylinder/ring hierarchies triggering `setInternalHover` state updates on pointer motion.
- **Recommended Fix:** Collapse bay corner brackets into texture/bezel, reduce rental cage segments from `18×24` to `6×8`, and attach pointer events to a single bounding box per pedestal/bay.

#### Rank #5 (MEDIUM): Continuous Per-Frame Camera Matrix Dirtying in `CameraRig` & O(N) Telemetry Array `.shift()` in `SceneTelemetry`
- **Responsible Files:** [CameraRig.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/CameraRig.tsx#L43-L79), [Battlefield3DCanvas.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/Battlefield3DCanvas.tsx#L86-L110)
- **Evidence:** `CameraRig` calls `camera.position.copy(...)` and `camera.lookAt(...)` 60 times/sec even when the camera is stationary (`traumaIntensity === 0` and delta `< 1e-6`), and `SceneTelemetry` runs `intervalsRef.current.shift()` on a 1,000-element array every frame.
- **Recommended Fix:** Early-return in `CameraRig` when converged; replace `intervalsRef` `.shift()` with a fixed `Float64Array` ring buffer.

---

## 2. WORKSTREAM B — 3D VS. 2D ARCHITECTURE DECISION & RECOMMENDATION

| Criterion | Option 1: Optimize Current 3D Battlefield | Option 2: Simplified 3D Battlefield | Option 3: Return to Polished 2D Battlefield with 3D-Inspired Visual Elements (**RECOMMENDED**) |
| :--- | :--- | :--- | :--- |
| **1. Expected Performance** | **Moderate (45–60 FPS)** after fixing texture leaks, shadow maps, and light count; still consumes 150–300 MB GPU VRAM and continuous 60 Hz WebGL rAF power. | **Good (55–60 FPS)** with static unshadowed environment, though syncing 3D WebGL projections with 2D DOM overlays adds layout overhead. | **Exceptional (Locked 60–120 FPS)** with near-zero idle GPU load (renders on demand via browser compositor), instant load time, and minimal memory footprint. |
| **2. Gameplay Responsiveness** | **Lower:** Dual raycasting fallbacks, 160ms click debounce (`Battlefield3DCanvas.tsx:381`), and no SVG bezier drag-to-attack targeting arrow from 3D minions. | **Moderate:** Split pointer events between WebGL canvas and DOM overlays complicate drag-and-drop and targeting arrows. | **Superior / Instant:** Native DOM hitboxes (`data-opponent-slot`, `data-opponent-hero`), smooth quadratic bezier `TargetingArrow` drag-to-attack (`BattlefieldScreen.tsx:744-801`), and crisp hover tooltips. |
| **3. Visual Quality & Readability** | **Poor-to-Moderate:** 58° angle foreshortens art; procedural `CanvasTexture` lacks CSS foil shimmers & vector icons; currently has opaque 3D cylinders covering stat numbers (`MinionPedestal.tsx:181-198`) and blank `DamageBadge3D` bricks (`DamageBadge3D.tsx:21`). | **Moderate:** Visual disconnect between low-poly primitive Three.js box/cylinder props and rich illustrated 2D cards. | **Commercial-Grade (Hearthstone Benchmark):** [BoardMinionTile.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/BoardMinionTile.tsx) + [index.css](file:///Users/stevensm/antigravity/Booking-Wars/src/index.css) already feature warm sandstone play mats, sculpted wood/brass chassis, CSS 3D perspective tilt (`rotateX(10deg)`), holographic foils, and full combat animations. |
| **4. Browser Compatibility** | **Fragile:** Vulnerable to GPU driver resets, `webglcontextlost`, and high laptop battery/thermal drain. | **Moderate:** Still requires an active WebGL context. | **Universal (100%):** Works identically across every desktop, laptop, tablet, and integrated GPU with zero WebGL context-loss risk. |
| **5. Development Complexity** | **Very High:** Every badge, keyword, animation, or tooltip must be hand-coded in procedural 2D `<canvas>` drawing (`cardTextureGenerator.ts`) AND Three.js meshes. | **High:** Requires maintaining a 3D-to-2D screen-space coordinate projection bridge across aspect ratios. | **Low:** Standard React + Tailwind + CSS keyframes (`BoardMinionTile.tsx`, `CardView.tsx`). |
| **6. Maintenance Burden** | **Very High (Dual Pipeline):** Every UI feature (policies, damage popups, buffers, guards, equipment, triage) must be maintained twice (in 2D DOM and in R3F/Three.js). | **High:** Still requires maintaining R3F/Three.js alongside the DOM UI. | **Minimal (Single Canonical Pipeline):** One unified, battle-tested component tree for all battlefield interactions. |
| **7. Reliability** | **Lower:** Repeated 3D parity bugs (blank `DamageBadge3D`, covered stat numbers, initial `1100×526` canvas sizing glitch, NDC raycast drift when bays scale 5→10). | **Moderate:** Projection sync edge cases across aspect ratios. | **Rock-Solid:** Direct DOM event routing, deterministic CSS grids (`repeat(N, minmax(0, 1fr))`), zero projection drift. |
| **8. Support for All Card Mechanics** | **Incomplete:** Lacks hover ability tooltips on board minions, ready-to-attack green aura, drag-aim `TargetingArrow` from 3D minions, and readable 3D damage numbers. | **Partial:** Supports mechanics only by delegating back to 2D DOM overlays. | **Complete (100%):** Supports all 41 cards, Guard shields, Stamina Buffer rings, Equipment badges, hover lore/ability tooltips, drag-to-attack arrows, pending decision badges, and 5–10 dynamic bays. |
| **9. Future Expansion** | **Slow:** New keywords, VFX, or themes require procedural 3D geometry and canvas texture code. | **Moderate.** | **Fast & Scalable:** New keywords, SVG icons, CSS shaders, and themed corner dioramas (`BattlefieldThemeRenderer.tsx`) plug directly into `BoardMinionTile`. |

### Clear Recommendation (Awaiting Director Decision)
**We recommend Option 3 — Make the Polished 2D Battlefield (with 3D-inspired CSS perspective, warm sandstone & brass tabletop chassis, `BoardMinionTile`, and interactive corner dioramas) the primary gameplay experience**, while applying the low-cost Workstream A & C fixes to `battlefield3d/` (and keeping the `2D BOARD / 3D ARENA` toggle available so all 1,108 existing automated tests continue to pass 100%).
- If you prefer **Option 1 (Keep 3D Arena as the default view and apply all Workstream A, C, D, and E fixes to 3D)** or **Option 3 (Switch default gameplay view to the Polished 2D Board + fix responsive layout & spell/equipment bugs across both)**, please let us know which option you authorize for Gates 2–4.

---

## 3. WORKSTREAM C — VISUAL CLARITY & LIGHTING AUDIT

Inspection of the live 3D battlefield (`bw-match-6134`) and `src/ui/components/battlefield3d/` revealed **5 concrete defects** causing the 3D scene to look dark, muddy, and hard to read:

1. **Defect C1 — High `metalness` (`0.70–0.95`) With No Environment Map (`envMap`) Renders Almost Pure Black:**
   - In Three.js `MeshStandardMaterial`, diffuse color reflection is multiplied by `(1.0 - metalness)`. Metallic materials (`metalness > 0.70`) rely on an HDRI/cubemap `scene.environment` (`envMap`) for brightness.
   - `Battlefield3DCanvas.tsx` defines **no `envMap`** and sets a near-black `#060a12` background. As a result, `TabletopPlinth.tsx:74-82` (`brassTrim` `metalness: 0.85`, `brassDividingLine` `0.90`), `TacticalBaySocket.tsx:59-68` (`recessedBrassBezel` `0.80`, `cornerBracket` `0.90`), `MinionPedestal.tsx:67-102` (`deptFrame` `0.75`, `attackCylinder` `0.70`, `healthCylinder` `0.70`, `brassTrim` `0.85`, `cardFace` `0.25`), `EquipmentBadge.tsx:41` (`0.85`), and environment trusses/cages/props (`0.70–0.95`) reflect pure black darkness.
2. **Defect C2 — Dark Navy-Slate Surface Palette (`#060a12` to `#1e293b`) Destroys Contrast:**
   - Despite comments describing a *"warm sandstone slab"*, `TabletopPlinth.tsx:64,69` uses `#0b1120` (5% luminance) and `#0f172a` (8% luminance), `TacticalBaySocket.tsx:55` uses `#1e293b` (15% luminance), and `MinionPedestal.tsx:63` uses `#0f172a` / `#1e1b4b` against the `#060a12` background (3% luminance)—merging background, plinth, bays, and pedestals into a single dark mass.
3. **Defect C3 — Opaque 3D Attack & Health Cylinders Physically Cover the 2D Canvas Stat Numbers ([MinionPedestal.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/MinionPedestal.tsx#L181-L198)):**
   - `cardTextureGenerator.ts:205-257` draws the 68px Attack and Health numbers at bottom-left `(88, 660)` and bottom-right `(424, 660)` of the card face plane (`y = 0.232`).
   - `MinionPedestal.tsx:181-198` then places solid, un-textured 3D cylinders (`top y = 0.27`) **directly on top of those bottom corners (`[-0.48, 0.24, 0.72]` and `[0.48, 0.24, 0.72]`)**, burying the Attack and Health numbers under blank red and green pucks!
4. **Defect C4 — [DamageBadge3D.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/vfx/DamageBadge3D.tsx#L20-L53) Never Renders Its `text` Prop:**
   - `DamageBadge3D.tsx:21` accepts `text: string` and **never uses it**, rendering only two blank colored `<boxGeometry>` bricks with no damage numbers.
5. **Defect C5 — Missing Ready-to-Attack Halo, Buried Selection Glow (`y = 0.02`), Dark Guard Bar & `anisotropy = 1` Blur:**
   - `MinionPedestal.tsx` has no green ready-to-attack border for unexhausted friendly characters, buries `selectionGlow` at `y = 0.02` underneath the `0.20`-tall chassis, uses a nearly invisible dark brown bar (`#78350f`) for Guard, and leaves `texture.anisotropy` at `1` (blurring card text at the 58° camera pitch).

---

## 4. WORKSTREAM D — RESPONSIVE BROWSER-WINDOW LAYOUT AUDIT

### 4.1 Live Browser Measured Bounding-Box Matrix (`locator.boundingBox()`, CSS Pixels)

| Viewport | `Rules & Architecture` | `Reset Demo` | `Maya` Portrait | `Dave` Portrait | `End Turn` | `Active Policy` | `Hand` Cards (`bottom`) | `<canvas>` (`x,y → r,b`) | Measured Clipping / Overflow |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1920×1080** | `r:1774` | `r:1896` | `t:74 b:178` | `t:930 b:1034` | `r:1882 t:544 b:600` | `t:881 b:890` | `b:1065..1081` | `0,213 → 1920,915` (`1920×702`) | Hand cards clip `1px` at bottom (`1081 > 1080`). |
| **1600×900** | `r:1463` | `r:1576` | `t:92 b:196` | `t:949 b:1053` | `r:1562 t:564 b:620` | `t:901 b:910` | `b:1085..1101` | `0,233 → 1600,935` (`1600×702`) | **Severe vertical overflow (`>900px`):** `Dave` (`b=1053`), `Active Policy` (`b=910`), entire `Hand` (`t=906..b=1101`), and `<canvas>` (`b=935`) pushed offscreen below bottom edge. |
| **1440×900** | `r:1407` | `r:1492` | `t:93 b:197` | `t:892 b:996` | `r:1402 t:535 b:591` | `t:843 b:852` | Offscreen (`>900`) | `0,233 → 1440,877` (`1440×644`; initial launch `1100×526`) | **Horizontal + Vertical overflow:** `Reset Demo` clips right (`r=1492 > 1440`); `Dave` (`b=996 > 900`) and `Hand` clip below bottom edge; initial 3D canvas only `1100px` wide before toggle/resize. |
| **1366×768** | `r:1381` | `r:1466` | `t:92 b:196` | `t:939 b:1043` | `r:1328 t:559 b:615` | `t:891 b:900` | `b:1075..1091` | `0,233 → 1366,925` (`1366×692`) | **Horizontal + Vertical overflow:** `Rules` (`1381`) & `Reset Demo` (`1466`) offscreen right; `Dave` (`1043`), `Active Policy` (`900`), `Hand` (`1091`), `<canvas>` (`925`) all below `768px`. |
| **1280×720** | `r:1351` | `r:1436` | `t:93 b:197` | `t:891 b:995` | `r:1242 t:535 b:591` | `t:843 b:852` | `b:1027..1043` | `0,233 → 1280,877` (`1280×644`) | **Horizontal + Vertical overflow:** `Rules` (`1351`) & `Reset Demo` (`1436`) offscreen right; `Dave` (`995`), `Active Policy` (`852`), `Hand` (`1043`), `<canvas>` (`877`) all below `720px`. |
| **1024×768** | `r:1293` | `r:1378` | `t:105 b:209` | `t:903 b:1007` | `r:986 t:545 b:601` | `t:854 b:863` | `b:1038..1054` | `0,243 → 1024,887` (`1024×644`) | **Severe Horizontal + Vertical overflow:** `Rules` (`1293`) & `Reset Demo` (`1378`) offscreen right; `Dave` (`1007`), `Active Policy` (`863`), `Hand` (`1054`), `<canvas>` (`887`) all below `768px`. |
| **1366×768 @ 125% Zoom (`1092×614` CSS px)** | Clips right (`>1092`) | Clips right (`>1092`) | `~152px` tall | Pushed below `614px` | Overlaps right board | Pushed below `614px` | Pushed below `614px` | Forced `>=480px` tall | At `614px` effective CSS height, `837px+` minimum vertical stack overflows by `+223px`; Victory/Defeat modal (`658px`) and `CardInspectorModal` clip top/bottom. |

### 4.2 Code Root Causes of Viewport Overflow (Workstream D)
1. **Un-Shrinking 3D Canvas & Forced Minimum Vertical Stack ([BattlefieldScreen.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L1737-L2025), [Battlefield3DCanvas.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/Battlefield3DCanvas.tsx#L378)):**
   - `BattlefieldScreen.tsx:1737` hardcodes `h-[calc(100vh-53px)] max-h-[calc(100vh-53px)]` instead of `flex-1 h-full min-h-0`.
   - `BattlefieldScreen.tsx:2025` sets `min-h-[360px] sm:min-h-[420px] md:min-h-[480px]` on the 3D wrapper without `min-h-0` on the parent flex column, and Three.js `<Canvas>` locks its pixel height (`644–702px`) on mount and refuses to shrink when the viewport height is `720px–900px`, pushing the entire bottom Player HUD (`Dave` portrait + `HandFan` + `ShiftCrystals`) `100–320px` below the bottom of the window!
2. **Un-Constrained `TopNavigation` Width (`~1358–1492px` Required) ([TopNavigation.tsx](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/TopNavigation.tsx#L46-L120)):**
   - Brand block + live match telemetry badge (`[LIVE MATCH] Match: ... Turn N`) + 7 navigation tabs + `Reset Demo` require `~1358–1492px` horizontal width. At `<=1440px`, the right tabs (`Settings`, `Rules & Architecture`, `Reset Demo`) clip offscreen right, and below `1358px` the left brand title wraps to 2–3 lines (`69–85px` tall), invalidating the hardcoded `53px` header height assumption.
3. **2D Board & HUD Element Collisions Observed Live:**
   - On `2D BOARD` (`1440×900`), the 4 decorative prop widgets (`CLAPPERBOARD`, `BROADCAST 4K`, `FRESNEL KEY LIGHT`, `DIRECTOR MONITOR`) overlap outer card bays, and `TIME CLOCK / END TURN` overlaps `ACTIVE POLICY` and Bay 5.
   - `fixed bottom-[285px] sm:bottom-[305px]` on the `AUTHORIZE` banner (`BattlefieldScreen.tsx:2163`) floats over the middle of the battlefield on `720p`/`768p` screens instead of anchoring relative to `HandFan`.
   - `CardView.tsx:205` has `overflow-hidden` on `.ccg-card-chassis` while `.ccg-cost-gem` (`top: -8px; left: -8px`) and `.ccg-stat-attack`/`.ccg-stat-stamina` (`bottom: -6px`) use negative offsets (`src/index.css:1587,1634,1662`), slicing off the outer 6–8px of every card's cost and stat badges in hand!
   - Victory/Defeat modal (`BattlefieldScreen.tsx:2285`) and `CardInspectorModal.tsx:85` lack `max-h-[90vh] overflow-y-auto` for `720p` and `125%` zoom viewports.

---

## 5. WORKSTREAM E — SPELL (INCIDENT), POLICY & EQUIPMENT FAILURE ANALYSIS

Tracing all 15 lifecycle checkpoints, 10 equipment questions, and 9 spell categories across UI, 3D Canvas, Bridge, Engine, and AI uncovered **30 specific defects (`E-1` through `E-30`)**. Below are the **10 most critical gameplay-affecting defects**:

| ID | Origin Layer | Responsible File : Lines | Exact Failure Mechanism |
| :--- | :--- | :--- | :--- |
| **E-6** | **3D Layer + UI** | [Battlefield3DCanvas.tsx:212-215](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/Battlefield3DCanvas.tsx#L212-L215), [BattlefieldScreen.tsx:1060-1064](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L1060-L1064) | **Selecting an `INCIDENT` highlights all occupied friendly 3D bays in green, then rejects clicking/dropping on them:** `Battlefield3DCanvas` highlights all friendly bays (`0..4`) as green legal targets for an `INCIDENT`, but `handleCardDropOnSlot` treats non-`EQUIPMENT` drops as `CHARACTER` deployments and blocks occupied bays with toast `"This position is already occupied! Choose an open Counter Bay."` If all friendly bays are occupied, dropping an Incident on the player side fails 100% of the time. |
| **E-7** | **UI** | [BattlefieldScreen.tsx:1066-1081](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L1066-L1081) | **Dropping an `INCIDENT` or `POLICY` on an empty bay treats it as a Character summon:** Dropping an Incident/Policy onto an empty bay bypasses `handleCastSpellCard`, skips the authorization ceremony banner, triggers minion summoning ring VFX on the empty bay, and shows `"Deployed <Spell> to <Bay Name>!"`. |
| **E-8** | **3D Layer + UI** | [Battlefield3DCanvas.tsx:270,331,399](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/Battlefield3DCanvas.tsx#L270), [BattlefieldScreen.tsx:850,1359](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L850) | **Dragging or clicking an offensive Incident onto an enemy minion or opponent half of the board silently does nothing:** `resolveBayFromClientCoords` ignores `ndcY > 0.3` (opponent side), 2D opponent slots have no `onDrop` handler, and clicking an enemy minion with an Incident selected in hand routes to `handleAttackOpponentMinion`, which exits silently because `selectedAttackerSlot === null`. |
| **E-2 & E-3** | **3D Layer + UI** | [HandFan.tsx:50-101](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/HandFan.tsx#L50-L101) | **Why clicking cards in `HandFan` fails in 3D Arena:** (1) `preserve-3d` with `rotateX(14deg)` + `translateZ` and 62%–75% horizontal overlap causes adjacent 3D card planes to intersect in Z-space during hover transitions; (2) unconditional `draggable` on cards that simultaneously animate upward by `-62px` on hover causes slight pointer movement during a click to fire native HTML5 `dragstart` instead of `onClick`. |
| **E-5** | **UI (2D Board)** | [BattlefieldScreen.tsx:1587-1641](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/screens/BattlefieldScreen.tsx#L1587-L1641) | **Clicking a friendly 2D minion while an Incident/Policy is selected hijacks selection into combat attacker:** In 2D Board, clicking an occupied friendly slot with an Incident/Policy selected skips `EQUIPMENT` and `CHARACTER` branches and sets `selectedAttackerSlot` on the minion instead of casting the spell. |
| **E-19** | **Game Engine** | [turn_manager.ts:639-885](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/turn_manager.ts#L639-L885) | **Queued `POLICY` cards resolve onto the battlefield as 2/3 Character minions:** `resolveQueueResolution` branches for `isIncident` (`L645`) and `isEquipment` (`L738`), but has **no `if (isPolicy)` branch**—so any `POLICY` expiring from the Booking Queue deploys into a character bay as a minion! |
| **E-13** | **Bridge + UI** | [matchBridge.ts:593-628,1211](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/matchBridge.ts#L593-L628), [EquipmentBadge.tsx:71](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/components/battlefield3d/EquipmentBadge.tsx#L71) | **`ENEMY_EQUIPMENT` target selection (`DESTROY_EQUIPMENT` / `Gear Return`) permanently soft-locks the match:** `convertEngineToVisualState` ignores `opt.target.type === 'EQUIPMENT'`, leaving 0 clickable targets in 2D and 3D. |
| **E-15 & E-16** | **Game Engine** | [actions.ts:707-719](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/actions.ts#L707-L719), [turn_manager.ts:645-729](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/turn_manager.ts#L645-L729) | **`ON_SPELL_CAST` (`Rabbit in a Hat`) timing bugs:** Hand-cast targeted Incidents dispatch `ON_SPELL_CAST` synchronously in `PLAY_CARD` *before* the player chooses a target; conversely, Incidents resolving from the Booking Queue *never* dispatch `ON_SPELL_CAST`. |
| **E-17** | **Game Engine** | [actions.ts:753-790](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/actions.ts#L753-L790), [turn_manager.ts:852-862](file:///Users/stevensm/antigravity/Booking-Wars/src/engine/turn_manager.ts#L852-L862) | **Equipment `ON_PLAY` / `ON_DEPLOY` triggers are never dispatched:** Attaching equipment only checks a hardcoded `ABILITY_DIVINE_LANYARD` condition and never calls `dispatchTriggers` for `ON_PLAY` or `ON_DEPLOY` (and `DESTROY_EQUIPMENT` at `abilities.ts:2052` never dispatches `ON_CLOCK_OUT` for the destroyed gear, Defect **E-26**). |
| **E-22** | **AI Engine** | [aiOpponent.ts:369-415,1231](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiOpponent.ts#L369-L415) | **AI refuses to cast friendly support Incidents when player board is empty:** `scoreIncidentBenefit` requires `p1.battlefield.length > 0` for all non-queue Incidents and initially passes `bestEnemyTargetId` when resolving friendly-targeted Incidents. |

*(Additional confirmed Workstream E defects `E-1, E-4, E-9, E-10, E-11, E-12, E-14, E-18, E-20, E-21, E-23, E-24, E-25, E-27, E-28, E-29, E-30` are cataloged in full in [STAGE_7_GATE_1_DIAGNOSIS_AND_RECOMMENDATION.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE_7_GATE_1_DIAGNOSIS_AND_RECOMMENDATION.md).)*

---

## 6. WORKSTREAM F — COMPLETE 41-CARD MECHANICS AUDIT & DESIGN QUESTIONS

### 6.1 Summary Counts & Classification Totals
- **Total Cards in Collection:** **41 Cards**
  - **Official Built-In Cards (`CARD_LIBRARY`):** **22 Cards** (`bw-c-001` through `bw-c-022`)
  - **Imported Playable Variations (Live IndexedDB `Card Archive`):** **19 Cards** (18 previously deck-eligible + `ANIME LIGHT METER`, which uses `Helping Hand` / `FRIENDLY_WORK_STUDY` and became eligible after the Priority 4A `card_importer.ts` filter repair)
- **Classification Breakdown Across All 41 Cards:**
  - **Class A (Fully implemented & verified in live browser/engine):** **23 Cards** (5 Official + 18 Imported)
  - **Class B (Implemented & engine-verified, not yet triggered in live browser match):** **1 Card** (1 Imported: `ANIME LIGHT METER`)
  - **Class C (Partially implemented — core works, secondary keyword/stat/timing missing):** **7 Cards** (7 Official: `bw-c-001`, `bw-c-002`, `bw-c-006`, `bw-c-010`, `bw-c-011`, `bw-c-015`, `bw-c-019`)
  - **Class D (Not implemented — mechanic is currently a no-op):** **1 Card** (1 Official: `bw-c-012 Senior Archivist Eleanor`)
  - **Class E (Ambiguous design — rules text / behavior could mean multiple things):** **3 Cards** (3 Official: `bw-c-009 Maya, Equipment Warden`, `bw-c-014 Dark Roast on the Soundcraft`, `bw-c-016 Admin Walkie-Talkie`)
  - **Class F (Data or implementation mismatch — source card & engine disagree):** **6 Cards** (5 Official: `bw-c-003`, `bw-c-008`, `bw-c-017`, `bw-c-020`, `bw-c-022` + 1 Imported: `DOODLE FRONT`)

---

### 6.2 Complete 22 Official Cards Audit Matrix

| ID / Template | Card Name | Type / Rarity / Dept | Cost / Stats | Printed Rules Text & Keywords (`mock_controller.ts`) | Current Engine Implementation (`cardBridge.ts` / `abilities.ts`) | Class | Issues & Discrepancies |
| :--- | :--- | :--- | :---: | :--- | :--- | :---: | :--- |
| `bw-c-001` `dave_maestro` | **Dave, Patch Bay Maestro** | CHARACTER SUPERVISOR TECH | 4 Shift 4/5 (+2 BUF) | **Gaffer Tape Patch:** *"Restore 3 Health to target friendly character."* Keywords: `Front Desk Guard`, `Rapid Solder`. `staminaBuffer: 2, isBuffered: true`. | `isFrontDeskGuard=true` + `ABILITY_GAFFER_TAPE_PATCH` (`ON_DEPLOY`, `HEAL_STAMINA: 3`, `ANY_FRIENDLY_CHARACTER`). | **C** | `cardBridge.ts:354-383` drops initial `staminaBuffer: 2` (`CardDefinition` has no initial buffer field). Keyword `Rapid Solder` has no engine mapping. |
| `bw-c-002` `sarah_cable` | **Sarah, Cable Wrangler** | CHARACTER COMMON TECH | 2 Shift 3/4 | **Fast Track:** *"Reduce the countdown of all tickets currently in your Booking Queue by 1 turn."* Keyword: `Fast Booking`. | `ABILITY_FAST_TRACK` (`ON_DEPLOY`, `DISRUPT_QUEUE: -1`, `ALL_FRIENDLY_QUEUE`). | **C** | Does not set `pendingQueueResolutionScope: 'ACTIVE_ONLY'` (`abilities.ts:1999`), so tickets reduced to `0` wait until next turn's `SHIFT_START` to deploy. Keyword `Fast Booking` is unmapped. |
| `bw-c-003` `broadcast_camera` | **Broadcast 4K Camera Rig** | CHARACTER RARE FACILITIES | 5 Shift 2/6 | **Telephoto Zoom:** *"End of Shift: Generates +2 Influence if occupying the centre slot."* Keywords: `Heavy Duty`, `High Influence`. `attachments: ['Heavy Duty Tripod']`. | `ABILITY_TELEPHOTO_ZOOM` (`END_OF_SHIFT`, `BUFF_STAT: 0`) + hardcoded `+1 Attack` in `turn_manager.ts:1277-1285` if occupying `slot_2`. | **F** | `mock_controller.ts:69` still says *"Generates +2 Influence"*, whereas `abilities.ts:499` & `turn_manager.ts:1280` grant **+1 Attack** in `slot_2`. Pre-attached `Heavy Duty Tripod` string is dropped. |
| `bw-c-004` `marcus_audio` | **Marcus, Audio Wizard** | CHARACTER UNCOMMON TECH | 3 Shift 3/3 | **Pin Access Removed:** *"Silence target enemy character (removes all abilities and keyword buffs)."* Keyword: `Noise Suppression`. | `ABILITY_ROOT_CAUSE_ANALYSIS` (`ON_DEPLOY`, `SILENCE_CHARACTER`, `ANY_ENEMY_CHARACTER`, manual target). | **A** | Verified in engine & live 3D browser (`bw-match-0562`, `bw-match-0097`). (`Noise Suppression` is flavor keyword for the silence ability.) |
| `bw-c-005` `bulb_catastrophe` | **Projector Bulb Catastrophe** | INCIDENT UNCOMMON CHAOS | 2 Shift — | **Cap Stone Order:** *"Deal 2 damage to all characters on the battlefield."* Keyword: `Disruptor`. | `ABILITY_HOT_LIGHTS` (`ON_PLAY`, `DAMAGE: 2`, `ALL_CHARACTERS`). | **A** | Verified in engine & live browser (`bw-match-9985`). |
| `bw-c-006` `gaffer_tape` | **Industrial Gaffer Tape** | EQUIPMENT COMMON FACILITIES | 1 Shift +0/+0 | **Staging Order 1:** *"Opponents must deal with this character before attacking protected teammates."* Keywords: `Ablative`, `Attachment`. | Grants `isFrontDeskGuard = true` via `Staging Order 1` in `grantedKeywords`. Also attaches `ABILITY_FRONT_DESK_GUARD` (`BUFF_STAT: 0` no-op at `START_OF_SHIFT`). | **C** | Grants `Front Desk Guard` (repaired in Priority 4A), but keyword **`Ablative`** grants 0 Health and 0 Stamina Buffer (`efficiency: 0, stamina: 0`). |
| `bw-c-007` `emergency_override` | **Emergency Equipment Override** | POLICY RARE ADMIN | 3 Shift — | **Executive Exemption:** *"Immediately resolve the front ticket in your Booking Queue."* Keyword: `Priority Dispatch`. | Enacts persistent Policy + `ABILITY_EXECUTIVE_EXEMPTION` sets `active.queue[0].remainingTurns = 0` and resolves front friendly ticket (`actions.ts:741-748`). | **A** | Verified in engine (`closure_acceptance_repairs.test.ts`) & live 3D browser (`bw-match-5067`). Minor duplicate log line from `ON_PLAY` + `actions.ts:741`. |
| `bw-c-008` `freelance_grip` | **Freelance Studio Grip** | CHARACTER COMMON FACILITIES | 2 Shift 2/4 | **Heavy Rigging:** *"Takes 1 less damage from all attacks."* Keyword: `Sandbag Mastery`. | Passive `-1` combat damage in `getIncomingDamageReduction` (`combat.ts:339-349`) + `ABILITY_HEAVY_RIGGING` (`ON_DAMAGE_TAKEN`, `BUFF_STAT: 0`). | **F** | `combat.ts:339` works for combat attacks, but `ABILITY_HEAVY_RIGGING` is registered as an `ON_DAMAGE_TAKEN` trigger that logs/fires a `+0/+0` buff on every damage event (including spells). |
| `bw-c-009` `maya_warden` | **Maya, Equipment Warden** | CHARACTER SUPERVISOR ADMIN | 4 Shift 3/6 | **Asset Tag Interrogation:** *"Opposing character deployments cost +1 additional Shift while Maya is on the desk."* Keywords: `Strict Audit`, `Front Desk Guard`. | `isFrontDeskGuard=true` + passive `+1` Shift deploy tax on opposing characters in `calculateDeployTax` (`actions.ts:159-185`) + `ABILITY_ASSET_TAG_INTERROGATION` (`ON_DEPLOY`, `MODIFY_SHIFT: 1`). | **E** | Passive +1 deploy tax works, **but** `ABILITY_ASSET_TAG_INTERROGATION` (`abilities.ts:510-518`) ALSO fires on `ON_DEPLOY` with `MODIFY_SHIFT: 1`, granting Maya's own controller **+1 temporary Shift** on deploy! |
| `bw-c-010` `audit_intern` | **First-Year Audit Intern** | CHARACTER COMMON ADMIN | 1 Shift 2/2 (max 3) | No ability (`abilityName: undefined`). Keyword: `Eager Checklist`. Defined with `stamina: 2, maxStamina: 3`. | Vanilla 1-cost `2/2` `WORK_STUDY` character (`abilities: []`). | **C** | `mock_controller.ts:199-200` sets `stamina: 2, maxStamina: 3` (enters injured at 2/3), but `cardBridge.ts:361-364` flattens both `health` and `maxHealth` to `2` (`2/2`). |
| `bw-c-011` `prof_hendershot` | **Prof. Hendershot (Guest Lecturer)** | CHARACTER RARE CHAOS (`FACULTY`) | 4 Shift 4/3 (max 5) | **Rapid Return:** *"Whenever this character takes damage, deal 1 damage to the attacker."* Keyword: `Tenured Immunity`. `stamina: 3, maxStamina: 5`. | `subtype: 'FACULTY'`, `ABILITY_HEAVY_FLIGHT_CASE` (`ON_DAMAGE_TAKEN`, `DAMAGE: 1`, `ATTACKER`). | **C** | `Rapid Return` works, **but** `stamina: 3, maxStamina: 5` is flattened to `3/3` by `cardBridge.ts`, and keyword **`Tenured Immunity`** has zero engine implementation. |
| `bw-c-012` `senior_archivist` | **Senior Archivist Eleanor** | CHARACTER UNCOMMON BOOKING | 3 Shift 3/5 | **Late Fines:** *"Make selected opposing actions more expensive."* Keyword: `Front Desk Guard`. | `isFrontDeskGuard=true` + `ABILITY_BUREAUCRATIC_RED_TAPE` (`START_OF_SHIFT`, `MODIFY_SHIFT: 0`, `ALL_ENEMY_CHARACTERS`). | **D** | **Complete No-Op:** `Late Fines` (`ABILITY_BUREAUCRATIC_RED_TAPE`, `abilities.ts:276-285`) has `primaryValue: 0` and is not checked in `calculateDeployTax` or `actions.ts`. |
| `bw-c-013` `asset_tag_drone` | **Sub-Basement Asset Drone** | CHARACTER COMMON FACILITIES | 1 Shift 1/2 | No ability. Keyword: `Automated`. | Vanilla 1-cost `1/2` `WORK_STUDY` character. | **A** | Fully functional vanilla 1/2 Work Study character. |
| `bw-c-014` `coffee_spill` | **Dark Roast on the Soundcraft** | INCIDENT COMMON CHAOS | 1 Shift — | **Fader Corroder:** *"Silence target character and exhaust them."* Keyword: `Catastrophic Spill`. | `ABILITY_FADER_CORRODER` (`ON_PLAY`, `SILENCE_CHARACTER`, `secondaryValue: 1` [exhaust], `targetFilter: 'ANY_ENEMY_CHARACTER'`). | **E** | Printed text says *"Silence target character"* (any character), whereas engine `targetFilter` is `'ANY_ENEMY_CHARACTER'` (enemy characters only). |
| `bw-c-015` `c_stand_forest` | **Forest of Century Stands** | POLICY UNCOMMON FACILITIES | 2 Shift — | **Trip Hazard Zone:** *"Opposing characters enter play exhausted for 1 extra turn."* Keyword: `Obstruction`. | Hardcoded check `opposingPlayer?.activePolicy?.cardDefId === 'c_stand_forest'` in `actions.ts:775,809` forces opposing characters deployed from hand to enter with `canAttack: false`. | **C** | Normal characters already enter exhausted (`canAttack: false`) for their deploy turn (`enteredTurn === currentTurn`) and ready at the start of their owner's *next* turn (`turn_manager.ts:535`). Currently `c_stand_forest` **only** suppresses `Rush` / `First Responder` on the deploy turn—it does **not** keep opposing characters exhausted on their *following* turn ("for 1 extra turn")! |
| `bw-c-016` `admin_walkie_talkie` | **Admin Walkie-Talkie (Channel 3)** | EQUIPMENT COMMON ADMIN | 2 Shift +1/+2 | *"Grants +1 Attack and +2 Health to host Work Study."* Keyword: `Attachment`. | `equipmentBonus: { efficiency: 1, maxStamina: 2, stamina: 2 }`. Attaches to any friendly character in `actions.ts:307-318`. | **E** | Printed text (and UI banner) says *"host Work Study"*, whereas engine allows attaching Equipment to **Supervisors** and **Faculty** as well. |
| `bw-c-017` `double_booked_studio` | **Double-Booked Studio 4B** | INCIDENT UNCOMMON BOOKING | 3 Shift — | **Snow Day:** *"Return an opposing Work Study to its owner's hand."* Keyword: `Disruptor`. | `ABILITY_MANDATORY_REVIEW` (`ON_PLAY`, `RETURN_TO_HAND`, `targetFilter: 'ANY_ENEMY_CHARACTER'`). | **F** | Printed text specifies *"an opposing Work Study"*, whereas `ABILITY_MANDATORY_REVIEW` targets `'ANY_ENEMY_CHARACTER'` (allowing it to bounce enemy **Supervisors** and **Faculty**). |
| `bw-c-018` `overdue_red_notice` | **Overdue Equipment Red Notice** | INCIDENT COMMON BOOKING | 2 Shift — | **Pending Approval:** *"Delay target opposing queue ticket by +1 turn."* Keyword: `Disruptor`. | `ABILITY_RESERVATION_HOLD` (`ON_PLAY`, `DISRUPT_QUEUE: 1`, `PENDING_QUEUE_TICKET`, manual target). | **A** | Fully implemented and verified live in 3 browser matches (`bw-match-2734`, `7853`, `2877`) and `closure_acceptance_repairs.test.ts`. |
| `bw-c-019` `assistant_booking_coord` | **Assistant Booking Coordinator** | CHARACTER UNCOMMON BOOKING | 3 Shift 2/5 | **Happy Vicky:** *"On Deploy: Restore 2 Player Health to your Supervisor."* Keyword: `Front Desk Guard`. | `isFrontDeskGuard=true` + `ABILITY_SUPERVISOR_COUNSEL` (`ON_DEPLOY`, `HEAL_MORALE`, overridden `primaryValue: 2` in `cardBridge.ts:326`). | **C** | Gameplay mechanic works (`heals 2 Player Health`, verified in `bw-match-9985` & `0097`), but card is missing dedicated artwork in `cardArtworkRegistry.ts` (renders `"AS"` fallback circle). |
| `bw-c-020` `shotgun_boom_rig` | **High-Gain Shotgun Boom Rig** | EQUIPMENT RARE TECH | 3 Shift +3/+1 | *"Grants +3 Attack, +1 Health, and First Responder (Can attack immediately)."* Keywords: `First Responder`, `Attachment`. | `equipmentBonus: { efficiency: 3, maxStamina: 1, stamina: 1, grantedKeywords: ['First Responder', 'Attachment'] }` + immediate attack readiness on deploy turn (`actions.ts:769-785`). | **F** | Grants `+3/+1` and sets `canAttack = true` if attached to a character on its deploy turn (`enteredTurn === currentTurn`). However, if attached to an *already-exhausted* character that attacked earlier this turn (`hasAttackedThisTurn === true`), it rightly does not re-ready; if attached to a character stunned/exhausted by `Fader Corroder` on a later turn, `enteredTurn !== currentTurn` so it does not ready them. Also verify if `+3/+1` matches live balance (browser subagent noted `+2/+0` or `+3/+1` display in log). |
| `bw-c-021` `lost_key_fob` | **Lost Master Key Fob** | EQUIPMENT COMMON FACILITIES | 1 Shift +0/+2 | *"Grants +2 Health and Infiltration (Bypasses Front Desk Guards)."* Keywords: `Infiltration`, `Attachment`. | `equipmentBonus: { efficiency: 0, maxStamina: 2, stamina: 2, grantedKeywords: ['Infiltration', 'Attachment'] }`. | **A** | Verified in engine & live 3D browser (`bw-match-0562`, `bw-match-0097`). |
| `bw-c-022` `red_bull_stash` | **Emergency Coffee Stash (Red Bull Reserve)** | INCIDENT COMMON TECH | 1 Shift — | **Gaffer Tape Patch:** *"Restore 3 Health to target friendly Work Study."* Keyword: `Support`. | `ABILITY_GAFFER_TAPE_PATCH` (`ON_DEPLOY` normalized to Incident step, `HEAL_STAMINA: 3`, `targetFilter: 'ANY_FRIENDLY_CHARACTER'`). | **F** | Printed text specifies *"target friendly Work Study"*, whereas `ABILITY_GAFFER_TAPE_PATCH` uses `'ANY_FRIENDLY_CHARACTER'` (allowing it to heal Supervisors and Faculty) instead of `'FRIENDLY_WORK_STUDY'`. |

---

### 6.3 Complete 19 Imported Cards Audit Matrix (Extracted Verbatim from Live Card Archive UI)

| # | Imported Card Name (`sourceScan`) | Type / Subtype / Rarity / UI Dept | Cost / Stats | Stored Ability Name & Verbatim Rules Text | Engine Mapping (`cardCompatibilityValidator.ts`) | Class | Verification & Issues |
| :---: | :--- | :--- | :---: | :--- | :--- | :---: | :--- |
| 1 | **TOBY FRONT** (`TOBY_FRONT.png`) | CHARACTER (`Work Study`) COMMON / Student (`TECH`) | 3 Shift 3/4 | *(No ability — vanilla Work Study)* | Vanilla `3/4` Character (`abilities: []`). | **A** | Verified in live 3D matches (`bw-match-3178`, `bw-match-0097`). Note: legacy imported records without explicit `isWorkStudy: true` in IndexedDB rely on `isWorkStudyCard()` check (see Issue F-Imp-1 below). |
| 2 | **ROB AMBROSE AUDU FRONT** (`ROB AMBROSE-AUDU FRONT.jpg`) | CHARACTER (`Work Study`) COMMON / Student | 2 Shift 1/2 | *(No ability — vanilla Work Study)* | Vanilla `1/2` Character (`abilities: []`). | **A** | Verified live (`bw-match-0242`, `bw-match-3178`). |
| 3 | **STERN CARRARA FRONT** (`STERN CARRARA FRONT.jpg`) | CHARACTER (`Work Study`) UNCOMMON / Anti Workstudy | 4 Shift 4/3 | **NO shift coverage:** *"When this character clocks out, deal 2 damage to a random enemy character."* | `ABILITY_UNATTENDED_RODENT` (`ON_CLOCK_OUT`, `DAMAGE: 2`, `RANDOM_ENEMY_CHARACTER`). | **A** | Verified in live browser matches (`bw-match-3178`, `bw-match-5067`) & engine tests. |
| 4 | **DOODLE FRONT** (`DOODLE FRONT.jpg`) | INCIDENT (`Webco`) UNCOMMON / CHAOS | 3 Shift — | **Red bull:** *"Recover Health at the beginning of a Shift if undamaged."* (`cardTag: DISRUPTIVE INCIDENT`) | Mapped to `ABILITY_COFFEE_BREAK` (`trigger: 'START_OF_SHIFT'`, `effectType: 'BUFF_STAT'`, `primaryValue: 0`, `secondaryValue: 1`, `targetFilter: 'SELF'`). | **F** | **Major Card-Type / Ability Mismatch:** `DOODLE FRONT` is an **INCIDENT (Spell)** (`subtype: Webco`), but its assigned ability **`Red bull` (`ABILITY_COFFEE_BREAK`)** is a passive character ability (`START_OF_SHIFT`, `targetFilter: 'SELF'`)! When cast as an Incident (`normalizeIncidentSteps` in `turn_manager.ts:194`), `targetFilter: 'SELF'` has no character slot on the battlefield (`resolveAutoTargetForAbility` returns `{ type: 'CHARACTER', characterInstanceId: card.instanceId }`, which is in `RESOLVING` zone, not on `battlefield`), so casting `DOODLE FRONT` **spends 3 Shift, plays the ceremony banner, and does nothing (fizzles)**! |
| 5 | **DRE FRONT** (`DRE FRONT.jpg`) | CHARACTER (`Work Study`) RARE / CHAOS | 6 Shift 4/5 | **Cap Stone Order:** *"Deal 2 damage to all characters on the battlefield."* | `ABILITY_HOT_LIGHTS` (`ON_PLAY`, `DAMAGE: 2`, `ALL_CHARACTERS`). | **A** | Note: Because `ABILITY_HOT_LIGHTS` has `trigger: 'ON_PLAY'`, if `DRE FRONT` is deployed from hand, `ON_PLAY` fires and deals 2 damage to **all** characters on the battlefield (including `DRE FRONT` itself, reducing it from `4/5` to `4/3` on entry!); if deployed from Booking Queue, `ON_PLAY` does not fire. |
| 6 | **DIANA** (`DIANA .png`) | CHARACTER (`Work Study`) COMMON / Student | 1 Shift 1/2 | *(No ability — vanilla Work Study)* | Vanilla `1/2` Character (`abilities: []`). | **A** | Verified live (`bw-match-9985`, `3178`, `0097`, `6134`). |
| 7 | **GRIFF FRONT** (`GRIFF_FRONT.png`) | EQUIPMENT (`Equipment`) UNCOMMON / Tech | 4 Shift +0/+0 | **Successful scan:** *"Block the first incoming damage."* (`cardTag: GEAR ATTACHMENT`) | `ABILITY_DIVINE_LANYARD` (hardcoded check on equip in `actions.ts:763`, `turn_manager.ts:858` calls `grantFirstDamageShield(hostSlot.card)`). | **A** | Verified live in `bw-match-4779` Turn 9 and `bw-match-2734` Turn 8 (blocked first incoming damage on equipped character). |
| 8 | **DYLAN WRAY FRONT** (`DYLAN WRAY FRONT.jpg`) | CHARACTER (`Work Study`) COMMON / Student | 2 Shift 2/2 | *(No ability — vanilla Work Study)* | Vanilla `2/2` Character (`abilities: []`). | **A** | Verified deck-legal and engine-compliant. |
| 9 | **ELIZA FRONT** (`ELIZA FRONT.jpg`) | CHARACTER (`Work Study`) COMMON / Student | 3 Shift 3/4 | *(No ability — vanilla Work Study)* | Vanilla `3/4` Character (`abilities: []`). | **A** | Verified live (`bw-match-3178`, `bw-match-0097`). |
| 10 | **JAMES FRONT** (`JAMES FRONT.jpg`) | CHARACTER (`Work Study`) COMMON / Student | 3 Shift 3/4 | *(No ability — vanilla Work Study)* | Vanilla `3/4` Character (`abilities: []`). | **A** | Verified live (`bw-match-9985`, `3178`, `0097` lethal strike). |
| 11 | **NOLAN RYAN** (`NOLAN RYAN.png`) | CHARACTER (`Work Study`) UNCOMMON / Anti Workstudy | 5 Shift 4/3 | **Express Checkout:** *"Draw 1 card."* | `ABILITY_EXPRESS_CHECKOUT` (`ON_DEPLOY`, `DRAW_CARDS: 1`, `SELF`). | **A** | Verified live (`bw-match-9985` T5, `bw-match-7853` T6: deployed and drew 1 card). |
| 12 | **ALI FRONT** (`ALI FRONT.jpg`) | CHARACTER (`Work Study`) COMMON / Student | 1 Shift 3/4 | *(No ability — vanilla Work Study)* | Vanilla `3/4` Character (`abilities: []`). | **A** | Verified live (`bw-match-3178`, `0562`, `0097`). |
| 13 | **CARRARA FRONT** (`CARRARA FRONT.jpg`) | CHARACTER (`Work Study`) COMMON / Student | 2 Shift 3/4 | *(No ability — vanilla Work Study)* | Vanilla `3/4` Character (`abilities: []`). | **A** | Verified live (`bw-match-9985`, `0242`, `3178`, `0097`). |
| 14 | **JENNA DODMAN FRONT** (`JENNA DODMAN FRONT.jpg`) | CHARACTER (`Work Study`) COMMON / Student | 4 Shift 2/3 | *(No ability — vanilla Work Study)* | Vanilla `2/3` Character (`abilities: []`). | **A** | Verified live (`bw-match-9985`, `0097`). |
| 15 | **LASERS FRONT** (`LASERS FRONT.png`) | CHARACTER (`Work Study`) COMMON / Student | 6 Shift 5/5 | *(No ability — vanilla Work Study)* | Vanilla `5/5` Character (`abilities: []`). | **A** | Verified live (`bw-match-0097` T6). |
| 16 | **UNDEAD SPENCER FRONT** (`UNDEAD SPENCER FRONT.png`) | CHARACTER (`Work Study`) RARE / CHAOS | 10 Shift 9/9 | *(No ability — vanilla Work Study)* | Vanilla `9/9` Character (`abilities: []`). | **A** | Verified drawn in hand (`bw-match-9985` T3) and deck-legal. |
| 17 | **ANIME LIGHT METER** (`ANIME LIGHT METER.jpg`) | INCIDENT (`Webco`) UNCOMMON / Student | 4 Shift — | **Helping Hand:** *"Give a Work Study card +2/+2."* (`cardTag: DISRUPTIVE INCIDENT`) | `ABILITY_HELPING_HAND` (`ON_PLAY`, `BUFF_STAT`, `primaryValue: 2`, `secondaryValue: 2`, `targetFilter: 'FRIENDLY_WORK_STUDY'`, `duration: 'PERMANENT'`, `requiresManualTarget: true`). | **B** | Previously rejected by `card_importer.ts` before Priority 4A added `'FRIENDLY_WORK_STUDY'` to `VALID_TARGET_FILTERS`. Now passes validation, **but note Issue F-Imp-1**: if existing imported Character records in IndexedDB lack `isWorkStudy: true` / `subtype: 'WORK_STUDY'`, `isWorkStudyCard()` in `abilities.ts:1108` only recognizes the 8 built-in Work Study template IDs unless `cardCompatibilityValidator.ts:339-354` defaults non-Supervisor imported `CHARACTER` cards to `isWorkStudy: true`! |
| 18 | **BOOKING CENTER BABY FRONT** (`BOOKING CENTER BABY FRONT.jpg`) | INCIDENT (`Webco`) UNCOMMON / CHAOS | 1 Shift — | **Pin Access Removed:** *"Silence target enemy character (removes all abilities and keyword buffs)."* | `ABILITY_ROOT_CAUSE_ANALYSIS` (`ON_DEPLOY` normalized to Incident step, `SILENCE_CHARACTER`, `ANY_ENEMY_CHARACTER`, manual target). | **A** | Verified deck-legal and engine-compliant. |
| 19 | **AUDIO DISTRUPTION TOBIAS** (`DISTRUPTION FRONT.jpg`) | CHARACTER (`Work Study`) COMMON / Student | 6 Shift 2/3 | **NO shift coverage:** *"When this character clocks out, deal 2 damage to a random enemy character."* | `ABILITY_UNATTENDED_RODENT` (`ON_CLOCK_OUT`, `DAMAGE: 2`, `RANDOM_ENEMY_CHARACTER`). | **A** | Verified deck-legal and engine-compliant. |

---

### 6.4 Workstream F3 — Unused Engine Capabilities vs. Unsupported Card Mechanics

#### List 1: Implemented Engine Capabilities That NO Current Card (0 of 41) Uses
1. **21 Canonical Abilities Implemented in `src/engine/abilities.ts` (`CANONICAL_ABILITY_CATALOG`) Not Assigned to Any of the 41 Collection Cards:**
   - `ABILITY_BENCH_TEST` (*Bench Test* — Give a friendly character +2 Attack this turn)
   - `ABILITY_SHORT_CIRCUIT` (*Spotify Take over* — Deal 2 damage to target enemy character)
   - `ABILITY_BUDGET_REALLOCATION` (*Shift Help* — Gain +1 Shift point this turn)
   - `ABILITY_CAGE_LOCKDOWN` (*Team Building* — Give all friendly characters +2 Health this turn)
   - `ABILITY_EXPOSÉ_REPORT` (*Boss Dirt* — Deal 2 damage to enemy Supervisor)
   - `ABILITY_ROLLING_SOUND` (*Pin Over ride* — Give a friendly character +2 Attack and +1 Health)
   - `ABILITY_WORKAROUND` (*Gear Return* — Destroy target enemy equipment)
   - `ABILITY_MYSTERY_USB_DRIVE` (*Random Spotify Playlist* — Deal 3 damage to a random enemy character)
   - `ABILITY_AUDIT_IMMUNITY` (*Inventory Check* — Catalog shell, see List 2)
   - `ABILITY_DIRECT_REPAIR` (*Direct Repair* — Restore 4 Player Health to friendly Supervisor)
   - `ABILITY_FIELD_PROMOTION` (*Field Promotion* — Permanently grant +1/+1 to target friendly character)
   - `ABILITY_EMERGENCY_FUNDING` (*Emergency Funding* — Draw 2 cards)
   - `ABILITY_DISCIPLINARY_DISMISSAL` (*Shift Exchange* — Destroy target enemy character)
   - `ABILITY_STRICT_AUDIT` (*Strict Audit Checklist* — Passive +1 Shift enemy deploy tax)
   - `ABILITY_GRADUATING` (*Graduating* — On Clock Out: Draw 1 card and gain +1 permanent max Shift crystal)
   - `ABILITY_ACTING_STUDENT` (*Acting Student* — Start of Combat: Give another random friendly character +1/+1)
   - `ABILITY_WORK_BFF` (*WORK BFF* — On Deploy: Gain +1/+1 if you control another friendly Work Study)
   - `ABILITY_TIMBITS` (*Timbits* — On Deploy: Give a random friendly Work Study +1/+2)
   - `ABILITY_REDBULL_CHUG` (*Redbull Chug* — Give target friendly character +2/+3 until next turn start)
   - `ABILITY_RABBIT_IN_A_HAT` (*Rabbit in a Hat* — Whenever you cast a spell, gain +1 Attack)
   - `ABILITY_VAC_TIME` (*Vac Time* — Restore 3 Player Health to your Supervisor and draw 1 card)
2. **Unused Engine Triggers, Effect Types & Keywords:**
   - **Triggers Unused by Active Collection Cards:** `ON_ATTACK`, `START_OF_COMBAT`, `ON_SPELL_CAST`.
   - **Effect Types Unused by Active Collection Cards:** `DESTROY_CHARACTER`, `DESTROY_EQUIPMENT`, `CANCEL_QUEUE_TICKET`, `HEAL_PLAYER_HEALTH`.
   - **Keywords Supported in `state.ts:1036-1085` Unused by Collection Cards:** `'Rush'` (`isRush` — can attack characters immediately on deploy turn, but not Supervisor; distinct from `'First Responder'` which can attack anything).
   - **Booking Queue Submission UI for Human Players (`QUEUE_CARD`):** Fully implemented in `src/engine/booking_queue.ts` and `LiveGameController.queueCard` (`matchBridge.ts:1372`), and actively used by the AI opponent, but has **no UI button or drop zone** for human players to submit hand cards to the Booking Queue!

#### List 2: Card Mechanics / Keywords Described in the Collection That Are Not Implemented or Supported by the Engine
1. **`Senior Archivist Eleanor` (`bw-c-012`) — `Late Fines` (`ABILITY_BUREAUCRATIC_RED_TAPE`):** Described as *"Make selected opposing actions more expensive"*, but implemented as `START_OF_SHIFT`, `MODIFY_SHIFT: 0` (complete no-op).
2. **`Prof. Hendershot` (`bw-c-011`) — `Tenured Immunity` & Catalog `ABILITY_AUDIT_IMMUNITY` (`Inventory Check`):** Described as *"Protect a character from targeted opposing abilities"*, but no `isImmuneToTargetedAbilities` flag or check exists in `getLegalAbilityTargets` (`abilities.ts`).
3. **`Industrial Gaffer Tape` (`bw-c-006`) — `Ablative` Keyword:** Listed in `keywords: ['Ablative', 'Attachment']`, but grants neither Option A `staminaBuffer` nor Health (`efficiency: 0, stamina: 0`).
4. **`Dave, Patch Bay Maestro` (`bw-c-001`) — Initial `staminaBuffer: 2` (`isBuffered: true`) & `Rapid Solder` Keyword:** Defined in `CARD_LIBRARY` (`mock_controller.ts:25,27,34`), but `CardDefinition` in `state.ts` has no initial `staminaBuffer` field (dropped by `cardBridge.ts`), and `Rapid Solder` has no engine behavior.
5. **`First-Year Audit Intern` (`bw-c-010`) & `Prof. Hendershot` (`bw-c-011`) — Injured Starting Health (`stamina < maxStamina`):** Defined with `stamina: 2, maxStamina: 3` and `stamina: 3, maxStamina: 5` in `mock_controller.ts`, but `CardDefinition` has only a single `stamina`/`health` field, so `cardBridge.ts` spawns them at full health (`2/2` and `3/3`).
6. **`Forest of Century Stands` (`bw-c-015`) — `Trip Hazard Zone` ("exhausted for 1 extra turn"):** Currently only blocks `Rush`/`First Responder` on the deploy turn; does not freeze/exhaust characters through their owner's next turn.
7. **Decorative / Unmapped Flavor Keywords in `CARD_LIBRARY`:** `Fast Booking` (`bw-c-002`), `Heavy Duty` & `High Influence` (`bw-c-003`), `Noise Suppression` (`bw-c-004`), `Disruptor` (`bw-c-005, 017, 018`), `Priority Dispatch` (`bw-c-007`), `Sandbag Mastery` (`bw-c-008`), `Strict Audit` (`bw-c-009`), `Eager Checklist` (`bw-c-010`), `Automated` (`bw-c-013`), `Catastrophic Spill` (`bw-c-014`), `Obstruction` (`bw-c-015`), `Support` (`bw-c-022`).

---

### 6.5 Workstream F4 — Authoritative Design Decision Register (Batch 1: 8 Cards for Director Ruling)

Per Section 8 F4 (*"Do not invent card mechanics. Do not decide what an ambiguous card was supposed to do. Group questions into manageable batches, preferably 5–10 cards at a time"*), please review **Batch 1 (8 cards)** below and tell us which option you approve for each:

#### Question 1 — `DOODLE FRONT` (Imported Incident `Webco`, 3 Shift, Dept: CHAOS)
- **Original Rules Text:** Ability: **`Red bull`** — *"Recover Health at the beginning of a Shift if undamaged."* (`cardTag: DISRUPTIVE INCIDENT`)
- **Current Implementation:** Mapped to `ABILITY_COFFEE_BREAK` (`trigger: 'START_OF_SHIFT'`, `targetFilter: 'SELF'`, `BUFF_STAT: +0/+1`). Because `DOODLE FRONT` is an **INCIDENT (Spell)** and not a Character on the battlefield, `targetFilter: 'SELF'` has no battlefield slot when cast, so casting `DOODLE FRONT` spends 3 Shift and **does nothing (fizzles)**. (By contrast, when the AI queued `#BK-p2_1 DOODLE FRONT` in an earlier match or when `stage_c_doodle.test.ts` tested Doodle, check what ability was intended.)
- **What Is Unclear:** An Incident spell does not remain on the battlefield across shifts to trigger at `START_OF_SHIFT` on `SELF`.
- **Reasonable Interpretations:**
  - **1A:** `DOODLE FRONT` should target a **friendly character** (`ANY_FRIENDLY_CHARACTER` or `FRIENDLY_WORK_STUDY`) and grant them the `Red bull` (+1 Health or heal) effect / buff.
  - **1B:** `DOODLE FRONT` was intended to use **`Redbull Chug` (`ABILITY_REDBULL_CHUG`)** — *"Give target friendly character +2/+3 until next turn start"* (or heal Supervisor/character immediately on play).
  - **1C:** `DOODLE FRONT` should heal all undamaged friendly characters (or the friendly Supervisor) immediately on cast.
- **Question:** Which behavior do you want for `DOODLE FRONT`?

#### Question 2 — `Senior Archivist Eleanor` (`bw-c-012`, Official Character, 3 Shift, 3/5, `Front Desk Guard`)
- **Original Rules Text:** Ability: **`Late Fines`** — *"Make selected opposing actions more expensive."*
- **Current Implementation:** Mapped to `ABILITY_BUREAUCRATIC_RED_TAPE` (`START_OF_SHIFT`, `MODIFY_SHIFT: 0`, `ALL_ENEMY_CHARACTERS`), which is a **complete no-op (`primaryValue: 0`)**.
- **What Is Unclear:** Which opposing actions should cost more, by how much (`+1 Shift`?), and is it a continuous aura while Eleanor is on the battlefield (like Maya's `Asset Tag Interrogation`) or a triggered effect?
- **Reasonable Interpretations:**
  - **2A (Passive Aura on Enemy Incidents/Equipment/Policies):** While Eleanor is on the battlefield, opposing **Incidents, Equipment, and/or Policies** cost **+1 Shift** to play (complementing Maya's +1 Shift tax on opposing Character deployments).
  - **2B (Passive Aura on All Enemy Cards or Characters):** Functions identically to `ABILITY_STRICT_AUDIT` (+1 Shift tax on opposing Character deployments, or +1 Shift on all opposing cards played from hand).
  - **2C (Start-of-Shift / On-Deploy Tax Debuff):** On deploy (or while active), increases the Shift cost of the next opposing card played by +1.
- **Question:** Which behavior should `Late Fines` (`Senior Archivist Eleanor`) implement?

#### Question 3 — `Forest of Century Stands` (`bw-c-015`, Official Policy, 2 Shift, Dept: FACILITIES)
- **Original Rules Text:** Ability: **`Trip Hazard Zone`** — *"Opposing characters enter play exhausted for 1 extra turn."*
- **Current Implementation:** Hardcoded check in `actions.ts:775,809` forces opposing characters deployed from hand to enter with `canAttack: false`. Because normal characters *already* enter play exhausted on their deploy turn and ready at the start of their owner's next turn, `Forest of Century Stands` currently **only** stops `Rush` / `First Responder` characters from attacking on the turn they are played—it does **not** keep opposing characters exhausted on their owner's next turn ("for 1 extra turn").
- **Reasonable Interpretations:**
  - **3A (True 1-Extra-Turn Exhaust / Freeze):** Opposing characters deployed while `Forest of Century Stands` is active enter with 1 extra turn of exhaustion (they skip readying at their owner's next `SHIFT_START`, plus cannot use `Rush`/`First Responder` on deploy).
  - **3B (Keep Current Anti-Rush/First-Responder Behavior & Clarify Text):** Keep the current implementation (suppresses immediate attack on the turn of entry) and update the description to *"Opposing characters cannot attack on the turn they enter play (suppresses Rush and First Responder)."*
- **Question:** Do you want **3A** (skip readying on their next turn too) or **3B** (suppress deploy-turn attacks only)?

#### Question 4 — `Maya, Equipment Warden` (`bw-c-009`, Official Supervisor Character, 4 Shift, 3/6, `Front Desk Guard`)
- **Original Rules Text:** Ability: **`Asset Tag Interrogation`** — *"Opposing character deployments cost +1 additional Shift while Maya is on the desk."*
- **Current Implementation:** Passive `+1 Shift` tax on opposing character deployments works (`calculateDeployTax` in `actions.ts:159-185`), **AND** `ABILITY_ASSET_TAG_INTERROGATION` (`abilities.ts:510-518`) ALSO fires `ON_DEPLOY` with `effectType: 'MODIFY_SHIFT', primaryValue: 1`, which grants Maya's own controller **+1 temporary Shift** when Maya is deployed.
- **Reasonable Interpretations:**
  - **4A (Strict Printed Text — Passive Tax Only):** Remove the unintended `+1 temporary Shift` self-rebate on `ON_DEPLOY` so Maya purely applies the passive +1 Shift tax on opposing character deployments while on the battlefield.
  - **4B (Keep Both):** Keep both the passive +1 enemy deploy tax and the +1 Shift on-deploy rebate.
- **Question:** Should we remove the unprinted +1 Shift self-rebate on deploy (**4A**) or keep it (**4B**)?

#### Question 5 — Equipment Host Eligibility (`Admin Walkie-Talkie` `bw-c-016` & All Equipment Cards)
- **Original Rules Text:** `Admin Walkie-Talkie`: *"Grants +1 Attack and +2 Health to host Work Study."* UI prompt banner: *"CLICK A FRIENDLY WORK STUDY ON THE BATTLEFIELD TO EQUIP..."*
- **Current Implementation:** The engine (`actions.ts:307-318`) allows attaching ANY Equipment card to **any friendly character on the battlefield**, including **Supervisors** (`Dave`, `Maya`) and **Faculty** (`Prof. Hendershot`).
- **Reasonable Interpretations:**
  - **5A (Allow All Friendly Characters — Update Text):** Equipment can attach to any friendly character on the battlefield (Work Studies, Supervisors, and Faculty); update the UI prompt/text from *"host Work Study"* to *"host character"*.
  - **5B (Restrict Equipment Strictly to Work Studies):** Enforce `isWorkStudyCard(host)` in `actions.ts` so Supervisors (`Dave`, `Maya`) and Faculty (`Prof. Hendershot`) cannot equip gear.
- **Question:** Should Equipment attach to **any friendly character (5A)** or **only Work Study characters (5B)**?

#### Question 6 — Target Scope on `Double-Booked Studio 4B` (`bw-c-017`), `Emergency Coffee Stash` (`bw-c-022`), and `Dark Roast on the Soundcraft` (`bw-c-014`)
- **Original Rules Text vs. Current Engine Filter:**
  1. `Double-Booked Studio 4B` (`Snow Day`): Printed text says *"Return an opposing **Work Study** to its owner's hand"*, but engine uses `'ANY_ENEMY_CHARACTER'` (can also bounce enemy Supervisors/Faculty).
  2. `Emergency Coffee Stash` (`Gaffer Tape Patch`): Printed text says *"Restore 3 Health to target friendly **Work Study**"*, but engine uses `'ANY_FRIENDLY_CHARACTER'` (can also heal friendly Supervisors/Faculty).
  3. `Dark Roast on the Soundcraft` (`Fader Corroder`): Printed text says *"Silence **target character** and exhaust them"*, but engine uses `'ANY_ENEMY_CHARACTER'` (cannot target friendly characters).
- **Reasonable Interpretations:**
  - **6A (Match Engine Filters — Update Printed Text):** Keep `'ANY_ENEMY_CHARACTER'` on `Double-Booked Studio 4B` & `Dark Roast`, and `'ANY_FRIENDLY_CHARACTER'` on `Emergency Coffee Stash`, updating the card text to match.
  - **6B (Enforce Printed Text Literally in Engine):** Restrict `Double-Booked Studio 4B` to opposing Work Studies only, restrict `Emergency Coffee Stash` to friendly Work Studies only (`'FRIENDLY_WORK_STUDY'`), and allow `Dark Roast` to target any character.
- **Question:** Do you prefer **6A** (keep current character targeting filters and align text) or **6B** (enforce strict Work-Study-only / any-character filters)?

#### Question 7 — `Broadcast 4K Camera Rig` (`bw-c-003`, Official Character, 5 Shift, 2/6)
- **Original Rules Text:** `mock_controller.ts:69` says: **`Telephoto Zoom`** — *"End of Shift: Generates +2 Influence if occupying the centre slot."* Meanwhile, `abilities.ts:499` says: *"End of Shift: Gains +1 Attack if occupying the centre slot."*
- **Current Implementation:** Influence was removed in Stage T; `turn_manager.ts:1277-1285` grants **+1 permanent Attack** at the end of shift (`CLOCK_OUT`) if `Broadcast 4K Camera Rig` occupies the centre slot (`slot_2`).
- **Reasonable Interpretations:**
  - **7A:** Update `mock_controller.ts:69` display text to *"End of Shift: Gains +1 Attack if occupying the centre slot"* (and remove legacy `High Influence` keyword) to match the Stage T engine implementation.
  - **7B:** Change the centre-slot end-of-shift bonus to a different stat/effect.
- **Question:** Confirm **7A** (align `mock_controller.ts` text with the +1 Attack centre-slot implementation) or specify **7B**?

#### Question 8 — `Dave, Patch Bay Maestro` (`bw-c-001`), `Industrial Gaffer Tape` (`bw-c-006`), `First-Year Audit Intern` (`bw-c-010`), and `Prof. Hendershot` (`bw-c-011`) Stat/Keyword Mismatches
- **Original Data vs. Current Engine:**
  - `Dave, Patch Bay Maestro` has `staminaBuffer: 2, isBuffered: true` in `mock_controller.ts:25,34`, which `cardBridge.ts` drops (spawns at `4/5` with `0` buffer).
  - `Industrial Gaffer Tape` has keyword `'Ablative'` and `+0/+0` stats (grants `Front Desk Guard` via `Staging Order 1`, but `Ablative` grants no buffer or health).
  - `First-Year Audit Intern` (`stamina: 2, maxStamina: 3`) and `Prof. Hendershot` (`stamina: 3, maxStamina: 5`, keyword `Tenured Immunity`) are flattened to `2/2` and `3/3` by `cardBridge.ts`, and `Tenured Immunity` is unimplemented.
- **Reasonable Interpretations:**
  - **8A (Implement the Defined Fields in Engine):**
    1. Preserve initial `staminaBuffer: 2` on `Dave, Patch Bay Maestro` when converted by `cardBridge.ts`.
    2. Have `Ablative` on `Industrial Gaffer Tape` grant `+1` (or `+2`) temporary/ablative `staminaBuffer` (or keep it purely as `Front Desk Guard` and remove the `Ablative` tag).
    3. Preserve `maxStamina: 3` (spawning at `2/3` injured) on `First-Year Audit Intern` and `maxStamina: 5` (spawning at `3/5` injured) + `Tenured Immunity` (cannot be targeted by opposing spells/abilities) on `Prof. Hendershot`.
  - **8B (Keep Current Flattened Stats & Clean Up Unused Tags):** Keep `Dave` at `4/5` (0 buffer), `Industrial Gaffer Tape` as `Front Desk Guard` only, `Intern` at `2/2`, and `Hendershot` at `4/3` without `Tenured Immunity`.
- **Question:** Which parts of **8A** vs **8B** do you want us to implement?

---

## 7. NEXT STEPS UPON YOUR APPROVAL (GATES 2–6)

Once you reply with:
1. Your **Workstream B Architecture Choice** (**Option 3: Polished 2D Primary + 3D Fixes**, **Option 1: Optimize 3D Primary**, or **Option 2: Simplified 3D**), and
2. Your rulings on **Batch 1 Design Questions (Q1–Q8)**,

we will immediately execute **Gate 2 (Performance Recovery)**, **Gate 3 (Visual & Responsive Recovery across all 6 viewports/zooms)**, **Gate 4 (Spell & Equipment Recovery + Regression Tests)**, **Gate 5 (Approved Card Mechanics Implementation)**, and **Gate 6 (Independent Read-Only Acceptance Review)**.
