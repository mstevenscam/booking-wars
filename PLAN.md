# BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
# 3D BATTLEFIELD PRESENTATION ARCHITECTURE PLAN (PLAN.md)

**Module:** 3D Battlefield Presentation Layer (`src/ui/components/battlefield3d/`)  
**Technology Stack:** React Three Fiber (`@react-three/fiber`), Drei (`@react-three/drei`), Three.js (`three`)  
**Authority:** `AGENTS.md`, `MULTI_AGENT_ENGINEERING_PROTOCOL.md`  
**Status:** DRAFT PROPOSAL — Gate 3 Final Plan for Acceptance  
**Date:** 2026-11-19  

> [!IMPORTANT]
> **GATE 3 SPECIFICATION ONLY — GATE 4 IMPLEMENTATION STRICTLY UNAUTHORIZED**  
> This document specifies the architectural, mathematical, geometric, and visual plan for the future 3D battlefield presentation upgrade. Per project governance directives, **no 3D dependencies are installed, no 3D scene or component code has been written, and no live UI modifications have been made**.

---

## 1. ARCHITECTURE OVERVIEW & ENGINE/PRESENTATION BOUNDARY

The 3D Battlefield Upgrade is architected as a **purely modular, unidirectional presentation layer**. It is strictly decoupled from the core rules, game engine, and action dispatching pipeline.

### 1.1 Explicit Engine and Presentation Boundary Guarantees:
1. **Engine as Sole Authority:** The core engine (`src/engine/`) remains 100% pure TypeScript and serves as the sole, authoritative source of truth for all game rules, damage computations, target validation, resource costs, queue management, and match lifecycle states.
2. **Read-Only State Consumption:** The 3D presentation layer receives read-only game state snapshots through a defined presentation adapter hook (`useBattlefield3DState.ts`), adapting the official `VisualGameState` emitted by `convertEngineToVisualState()` (`src/ui/archive/matchBridge.ts`).
3. **Approved Game Action Routing:** All user interactions within the 3D diorama (e.g. dragging a card to a tactical bay, clicking a friendly minion, aiming a targeting arc at an enemy) are routed strictly through the existing approved `onAction(action)` callback interface (`actionBridge3D.ts`), emitting standard engine action payloads (`DEPLOY_CARD`, `DECLARE_ATTACK`, `RESOLVE_ABILITY_TARGET`).
4. **Zero Direct Mutation:** The 3D renderer, scene graph, shaders, and props cannot directly mutate `GameState`, card properties, or player resources under any circumstances.
5. **Permanent 2D Fallback Availability:** The existing 2D `BattlefieldScreen.tsx` remains 100% functional and available at all times via a seamless view-toggle, ensuring zero disruption to existing players, decks, or test automation.
6. **Failure Isolation Guarantee:** Any 3D rendering fault, WebGL context loss, or shader runtime exception is trapped by `<Battlefield3DErrorBoundary>`, which automatically and cleanly reverts the UI to the 2D battlefield without interrupting, corrupting, or resetting the active game match.

```mermaid
flowchart TD
    subgraph Engine_Layer["Core Engine (Sole Authority - Pure TypeScript)"]
        GS["GameState (pure TypeScript source of truth)"]
        TM["turn_manager.ts / combat.ts / abilities.ts"]
        ACT["actions.ts (executeAction / validateAction)"]
    end

    subgraph Bridge_Layer["Bridge & Presentation Adapter (Read-Only Interface)"]
        MB["matchBridge.ts (convertEngineToVisualState)"]
        VGS["VisualGameState (Read-Only Snapshot)"]
        AD["useBattlefield3DState (Presentation Hook)"]
        AB["actionBridge3D.ts (Standard Engine Action Dispatch)"]
    end

    subgraph Presentation_Layer_3D["Standalone 3D Presentation Layer (React Three Fiber)"]
        R3F["Canvas (@react-three/fiber)"]
        SCENE["Scene Graph / World Environment"]
        BOARD["Tabletop Diorama Plinth (Independent 5-10 Dynamic Bays)"]
        CARDS["3D Dimensional Minion Plinths & Cards"]
        PROPS["12 Themed Cosmetic Corner Props"]
        VFX["3D Particle Systems & Shaders (Shields / Hits)"]
    end

    GS --> MB --> VGS --> AD --> Presentation_Layer_3D
    Presentation_Layer_3D -.->|"User Input (onAction Payloads)"| AB --> ACT --> TM --> GS
```

---

## 2. COMPLETE SCENE GRAPH & COMPONENT HIERARCHY

The 3D presentation layer is organized into a complete, properly nested component hierarchy with explicit component and node names for every parent and child. It clearly distinguishes **Shared Components** from **Theme-Specific Components**, establishes the three mutually exclusive world environments, specifies independent battlefield slot capacities for Player and Opponent, and maps directly to the target file structure in Section 9.

### 2.1 Complete Nested Component Tree

```
<Battlefield3DErrorBoundary> [Shared] (Catches WebGL/rendering faults; auto-reverts to 2D view)
  └── <Battlefield3DContainer> [Shared] (Responsive HTML wrapper, viewport sizing, layout boundaries)
        │
        ├── <Canvas shadows dpr={[1, 2]} camera={{ position: [0, 16.0, 10.0], fov: 42 }}> [Shared]
        │     │
        │     ├── <CameraRigController /> [Shared] (Enforces locked 58° pitch, frustum scaling, cursor sway, trauma shake)
        │     │
        │     ├── <SharedLightingRoot> [Shared] (Global illumination rig across all environments)
        │     │     ├── <AmbientLight intensity={0.35} />
        │     │     ├── <DirectionalKeyLight castShadow position={[8, 20, 10]} intensity={1.1} />
        │     │     └── <FillDirectionalLight position={[-8, 12, -6]} intensity={0.4} />
        │     │
        │     ├── <ThemeEnvironmentRoot activeTheme={theme}> [Shared] (Environment switcher: exactly 1 active branch)
        │     │     │
        │     │     ├── [MUTUALLY EXCLUSIVE OPTION A: Film Studio Soundstage] [Theme-Specific]
        │     │     │     └── <FilmStudioStageEnvironment>
        │     │     │           ├── <SoundstageAcousticWalls />
        │     │     │           ├── <CeilingCatwalkRig />
        │     │     │           ├── <TungstenKeyRigLight color="#ffb066" intensity={0.8} position={[6, 14, 4]} />
        │     │     │           ├── <CStandPropMesh position={[-12.0, 0, -6.0]} /> (Prop 1: 40" C-stand & sandbag)
        │     │     │           ├── <ClapperboardPelicanPropMesh position={[-11.5, 0, 4.5]} /> (Prop 2: Slate on Pelican case)
        │     │     │           ├── <FresnelSpotlightPropMesh position={[12.0, 0, -5.5]} /> (Prop 3: 2K Fresnel spotlight)
        │     │     │           └── <CoiledStingerPropMesh position={[11.0, 0, 5.0]} /> (Prop 4: Heavy-duty 50ft AC cable)
        │     │     │
        │     │     ├── [MUTUALLY EXCLUSIVE OPTION B: Media Equipment Rental Centre] [Theme-Specific]
        │     │     │     └── <RentalCentreEnvironment>
        │     │     │           ├── <PlywoodInventoryRacks />
        │     │     │           ├── <CounterPlinthDesks />
        │     │     │           ├── <CoolHalogenRigLight color="#e6f2ff" intensity={0.7} position={[0, 15, 0]} />
        │     │     │           ├── <BarcodeScannerPropMesh position={[-11.0, 0, 4.5]} /> (Prop 5: Scanner in cradle)
        │     │     │           ├── <FlightCasesPropMesh position={[-12.0, 0, -6.0]} /> (Prop 6: Stacked ATA flight cases)
        │     │     │           ├── <DymoLabelMakerPropMesh position={[11.5, 0, 4.8]} /> (Prop 7: Embossing label maker)
        │     │     │           └── <InspectionClipboardPropMesh position={[12.0, 0, -5.0]} /> (Prop 8: Condition report clipboard)
        │     │     │
        │     │     └── [MUTUALLY EXCLUSIVE OPTION C: Christmas Fantasy Hearth] [Theme-Specific]
        │     │           └── <ChristmasHearthEnvironment>
        │     │                 ├── <BrickHearthBackdrop />
        │     │                 ├── <OakMantelpiece />
        │     │                 ├── <FireplaceGlowLight color="#ff7722" intensity={1.2} position={[0, 4, -12]} />
        │     │                 ├── <HotCocoaMugPropMesh position={[-10.5, 0, 4.5]} /> (Prop 9: Mug with steam particles)
        │     │                 ├── <FraserFirGarlandPropMesh position={[0, 0.2, -7.0]} /> (Prop 10: Pine garland with lights)
        │     │                 ├── <WoodenNutcrackerPropMesh position={[-12.0, 0, -6.0]} /> (Prop 11: Painted nutcracker)
        │     │                 └── <BrassSleighBellsPropMesh position={[11.0, 0, 4.5]} /> (Prop 12: Brass sleigh bells on velvet)
        │     │
        │     ├── <ArenaChassisPlinth> [Shared] (Physical sandstone arena base with warm brass channel inlays)
        │     │     │
        │     │     ├── <SandstoneTabletopSurface /> [Shared] (Central physical playfield surface at Y = 0)
        │     │     ├── <BrassInlayGrid /> [Shared] (Machined brass channels separating tactical minion lanes)
        │     │     │
        │     │     ├── <OpponentBackfieldZone position={[0, 0, -4.8]}> [Shared] (Opponent command zone)
        │     │     │     ├── <HeroPortrait3D player="p2" /> (Illustrated portrait, Player Health seal)
        │     │     │     ├── <ShiftCrystalCluster3D player="p2" /> (Dynamic Shift crystals 1-10)
        │     │     │     ├── <ActivePolicyAlcove3D player="p2" /> (Enacted policy stand)
        │     │     │     └── <BookingQueueConveyor3D player="p2" /> (Opponent queue tickets in perspective)
        │     │     │
        │     │     ├── <BattlefieldGrid3D playerCapacity={playerVisibleSlots} opponentCapacity={opponentVisibleSlots}> [Shared]
        │     │     │     │
        │     │     │     ├── <DynamicBayContainer side="opponent" capacity={opponentVisibleSlots}> [Shared]
        │     │     │     │     └── <TacticalMinionBay slotIndex={N} key={`opp_bay_${N}`}> [Shared] (Independent 5 to 10 slots)
        │     │     │     │           └── <MinionPlinth3D slotId={`opp_slot_${N}`}> [Shared]
        │     │     │     │                 ├── <MinionCardModel card={slot.card} /> [Shared] (3D card mesh, art, frame)
        │     │     │     │                 ├── <AttackBadge3D value={slot.card.attack} /> [Shared] (Brass hexagonal seal)
        │     │     │     │                 ├── <HealthBadge3D value={slot.card.health} /> [Shared] (Crimson ruby seal)
        │     │     │     │                 └── <AttachmentsGroup3D> [Shared]
        │     │     │     │                       ├── <EquipmentAttachmentMesh equipment={slot.equipment} /> [Shared]
        │     │     │     │                       └── <DivineLanyardShieldMesh active={hasShield} /> [Shared]
        │     │     │     │
        │     │     │     └── <DynamicBayContainer side="player" capacity={playerVisibleSlots}> [Shared]
        │     │     │           └── <TacticalMinionBay slotIndex={N} key={`p1_bay_${N}`}> [Shared] (Independent 5 to 10 slots)
        │     │     │                 └── <MinionPlinth3D slotId={`p1_slot_${N}`}> [Shared]
        │     │     │                       ├── <MinionCardModel card={slot.card} /> [Shared] (3D card mesh, art, frame)
        │     │     │                       ├── <AttackBadge3D value={slot.card.attack} /> [Shared] (Brass hexagonal seal)
        │     │     │                       ├── <HealthBadge3D value={slot.card.health} /> [Shared] (Crimson ruby seal)
        │     │     │                       └── <AttachmentsGroup3D> [Shared]
        │     │     │                             ├── <EquipmentAttachmentMesh equipment={slot.equipment} /> [Shared]
        │     │     │                             └── <DivineLanyardShieldMesh active={hasShield} /> [Shared]
        │     │     │
        │     │     └── <PlayerForegroundZone position={[0, 0, 4.8]}> [Shared] (Player command zone)
        │     │           ├── <HeroPortrait3D player="p1" /> (Illustrated portrait, Player Health seal)
        │     │           ├── <ShiftCrystalCluster3D player="p1" /> (Dynamic Shift crystals 1-10)
        │     │           ├── <ActivePolicyAlcove3D player="p1" /> (Enacted policy stand)
        │     │           └── <BookingQueueConveyor3D player="p1" /> (Player queue tickets in perspective)
        │     │
        │     ├── <HandFanPresentation3D handCards={playerHand} /> [Shared] (Foreground perspective arc of player cards)
        │     │
        │     ├── <CombatVFXLayer> [Shared] (Visual effects, shaders, and particle systems)
        │     │     ├── <DivineLanyardShield3D /> (Translucent golden geodesic energy bubble)
        │     │     ├── <CombatStrikeVFX /> (Impact sparks, physical trauma flashes, floating damage numerals)
        │     │     ├── <HealSparklesVFX /> (Emerald sparkle particles)
        │     │     ├── <SpellBurstVFX /> (Bulb catastrophe halogen flash, dark roast coffee splash decal)
        │     │     └── <ParticleEmitterSystem /> (Shared GPU particle management)
        │     │
        │     └── <InputRaycastTargetingLayer> [Shared] (Interactive pointer raycasting and drop targets)
        │           ├── <RaycastDropTargetGrid /> (Hover detection, bay selection highlights)
        │           └── <QuadraticBezierTargetingArc /> (Animated targeting curve from source to target reticle)
        │
        └── <Battlefield2DHUDOverlay> [Shared] (HTML / Tailwind UI overlay positioned above Canvas)
              ├── <PhaseStatusBanner /> (Current turn phase indicator, Shift Start / Clock Out notices)
              ├── <ActionLogDrawer /> (Collapsible scrolling combat history)
              ├── <ViewModeToggleControl /> (Seamless 2D Classic <-> 3D Diorama switch pill)
              └── <PerformanceFallbackModal /> (HUD toast/modal suggesting 2D view on sustained low FPS)
```

---

## 3. CAMERA GEOMETRY, BOARD ARITHMETIC & RESPONSIVE COVERAGE

### 3.1 Correct Tactical Board Arithmetic
The tactical bay geometry is strictly calculated from the physical minion slot dimensions:
- **Individual Bay Width:** $1.60\text{ units}$
- **Bay Depth:** $2.20\text{ units}$
- **Inter-Bay Spacing:** $0.25\text{ units}$

#### Reconciled Width Calculations:
1. **Initial Five-Bay Layout (Slots 1–5):**
   $$\text{Width}_5 = (5 \times 1.60) + (4 \times 0.25) = 8.00 + 1.00 = 9.00\text{ units}$$
   - Centering: Spans horizontally from $X = -4.50$ to $X = +4.50$.
   - *(Note: All previous references to 9.2 units are reconciled to exactly 9.00 units).*
2. **Maximum Ten-Bay Layout (Slots 1–10):**
   $$\text{Width}_{10} = (10 \times 1.60) + (9 \times 0.25) = 16.00 + 2.25 = 18.25\text{ units}$$
   - Centering: Spans horizontally from $X = -9.125$ to $X = +9.125$.

```
       Camera [0, Y, Z]
          \
           \
            \  Line of Sight (distance D)
             \
              \  Pitch Angle θ = arctan(Y / Z) = 57.994° ≈ 58.0° (LOCKED CONSTANT)
               \
  ───────────────\──────────────── Tabletop Plane (Y = 0)
             Look-At Target [0, 0, 0] (Center of Arena)
```

### 3.2 Mathematical Pitch Angle Proof & Frustum Expansion
The camera rig maintains an exact high-angle diorama tilt ($\approx 58.0^\circ$) by scaling its coordinates along a fixed vector radiating from the origin:

$$\vec{P}_{\text{cam}}(k) = [0, 16.0 \cdot k, 10.0 \cdot k]$$

Where $k \in [1.00, 1.25]$ is the dynamic capacity expansion factor:

$$\tan(\theta) = \frac{Y(k)}{Z(k)} = \frac{16.0 \cdot k}{10.0 \cdot k} = \frac{16.0}{10.0} = 1.600$$

$$\theta = \arctan(1.600) \approx 57.994^\circ \approx 58.0^\circ \text{ (Strictly constant for all } k\text{)}$$

#### Camera Coordinate and Frustum Table Across Board Capacities:

| Board State | Visible Bays | Active Plinth Width | Expansion Factor ($k$) | Camera Position $[X, Y, Z]$ | Euclidean Distance ($D$) | Horizontal Frustum Width (16:9) |
|---|---|---|---|---|---|---|
| **Initial Base** | 5 bays per player | $9.00\text{ units}$ | $1.00$ | $[0, 16.00, 10.00]$ | $18.87\text{ units}$ | $25.75\text{ units}$ |
| **Mid Expansion** | 7 bays per player | $12.70\text{ units}$ | $1.10$ | $[0, 17.60, 11.00]$ | $20.75\text{ units}$ | $28.32\text{ units}$ |
| **Full Capacity** | 10 bays per player | $18.25\text{ units}$ | $1.25$ | $[0, 20.00, 12.50]$ | $23.58\text{ units}$ | $32.18\text{ units}$ |

### 3.3 Responsive Viewport Adaptation (Narrow Desktop & Laptop Displays)
The presentation layer does not assume a fixed 16:9 aspect ratio ($A = 1.778$). Standard desktop and laptop displays include 16:10 ($A = 1.600$, MacBook standard), 3:2 ($A = 1.500$, Surface), and floating window configurations ($A < 1.500$).

#### Adaptation Formula:
Because the camera local X-axis is parallel to the world X-axis, the horizontal tabletop span is:

$$W_{\text{view}} = 2 \cdot D \cdot \tan\left(\frac{\text{FOV}_v}{2}\right) \cdot A = 2 \cdot D \cdot \tan(21^\circ) \cdot A$$

To guarantee that the $18.25\text{-unit}$ ten-bay layout is never clipped on narrower viewports without rotating the camera, the camera rig applies a responsive aspect scale factor:

$$k_{\text{aspect}} = \max\left(1.0, \frac{1.60}{A}\right)$$

$$D_{\text{adjusted}} = D_{\text{base}} \cdot k \cdot k_{\text{aspect}}$$

$$\vec{P}_{\text{cam}} = [0, 16.0 \cdot k \cdot k_{\text{aspect}}, 10.0 \cdot k \cdot k_{\text{aspect}}]$$

#### Multi-Aspect Ratio Verification Table (Full 10-Bay Capacity):

| Display Aspect Ratio | Ratio ($A$) | $k_{\text{aspect}}$ | Adjusted Distance ($D$) | Horizontal Coverage ($W_{\text{view}}$) | Active 10-Bay Span | Tactical Margin (Left & Right) | Tactical Readability Guarantee |
|---|---|---|---|---|---|---|---|
| **16:9 Widescreen** | $1.778$ | $1.000$ | $23.58\text{ units}$ | $32.18\text{ units}$ | $18.25\text{ units}$ | $6.97\text{ units}$ per side | All 10 bays + all 4 props fully visible |
| **16:10 Laptop** | $1.600$ | $1.000$ | $23.58\text{ units}$ | $28.97\text{ units}$ | $18.25\text{ units}$ | $5.36\text{ units}$ per side | All 10 bays + all 4 props fully visible |
| **3:2 Laptop/Tablet**| $1.500$ | $1.067$ | $25.16\text{ units}$ | $28.97\text{ units}$ | $18.25\text{ units}$ | $5.36\text{ units}$ per side | All 10 bays 100% visible; zero tactical clipping |
| **4:3 Narrow Window**| $1.333$ | $1.200$ | $28.30\text{ units}$ | $28.97\text{ units}$ | $18.25\text{ units}$ | $5.36\text{ units}$ per side | All 10 bays 100% visible; zero tactical clipping |

#### Tactical Readability vs Cosmetic Props Priority Guarantee:
Tactical readability is paramount. The tactical bays always occupy the central $63\%\text{ to }75\%$ of the horizontal field of view. Cosmetic corner props ($X = \pm 11.5 \text{ to } \pm 12.0$) serve strictly as peripheral framing; the camera **never sacrifices card text or badge legibility** to accommodate corner props on narrow screens.

### 3.4 Camera Movement Constraints & Reduced Motion
- **Locked Orientation:** Pitch locked at $58.0^\circ$, yaw locked at $0^\circ$, roll locked at $0^\circ$. **Zero 360° orbital spins, freeform rotation, or camera flipping are permitted**.
- **Cursor Parallax Sway:** Clamped strictly to $X_{\text{offset}} \in [-0.4, +0.4]\text{ units}$, $Y_{\text{offset}} \in [-0.2, +0.2]\text{ units}$ (`lerp` factor: 0.05).
- **Combat Trauma Shake:** Clamped to max amplitude $0.3\text{ units}$ with exponential decay over $350\text{ms}$.
- **Reduced Motion:** When `prefers-reduced-motion` is active, cursor sway and trauma shakes are **completely disabled**, and bay reveal animations snap instantaneously.

---

## 4. TWELVE THEMED COSMETIC CORNER PROPS

Each of the three curated environments features exactly **four interactive cosmetic props** located outside the tactical bays.

> [!IMPORTANT]
> **COSMETIC PURITY GUARANTEE:**
> All 12 props are purely cosmetic visual and auditory interactions. They operate strictly inside local Three.js component state, dispatch ZERO game actions, and strictly NEVER mutate `GameState`, Player Health, Shift, card statistics, or phase flow.

### 4.1 Film Studio Soundstage (Default Theme)

| # | Prop Name | Location | Visual Appearance | Interactive Animation | Return to Idle |
|---|---|---|---|---|---|
| 1 | **Perimeter C-Stand with Sandbag** | Stage Left Perimeter `[-12.0, 0, -6.0]` | Stainless steel 40" grip stand with 2.5" grip head, extension arm, and 25lb orange cordura double-belly sandbag slung across the high leg. | Clicking triggers a physical nudge with a subtle metal creak audio-visual micro-sway ($\pm 3^\circ$). | Damps to steady vertical rest over 1.2s via damped spring physics. |
| 2 | **Production Slate / Clapperboard on Pelican Case** | Downstage Left Corner `[-11.5, 0, 4.5]` | Traditional acrylic clapperboard with black-and-white chevron sticks and white dry-erase slate marked "SCENE: 4B, TAKE: 1", resting flat on a rugged matte black Pelican 1510 hard case with stainless steel latch accents. | Clicking lifts the clapper arm to 45° and snaps it down with a crisp acoustic "CLACK" and subtle vibration shockwave. | Re-opens smoothly to resting 25° ready angle over 600ms. |
| 3 | **Vintage 2K Tungsten Fresnel Spotlight** | Stage Right Perimeter `[12.0, 0, -5.5]` | Cylindrical hammered-enamel green housing with ribbed glass fresnel lens, adjustable 4-leaf barn doors, and yellow power cable drop. | Clicking toggles between warm ambient 3200K beam glow and high-intensity key beam with a soft filament warm-up flare and subtle electrical hum. | Stabilizes into steady warm ambient beam without gameplay impact. |
| 4 | **Coiled 50ft Heavy-Duty Stinger (AC Cable)** | Downstage Right Corner `[11.0, 0, 5.0]` | Thick black 12/3 SOOW industrial rubber power cable neatly coiled in over-under loop with yellow Hubbell 15A male and female connectors. | Clicking produces a soft physics jostle where individual rubber loops bounce slightly. | Settles back flat onto soundstage floor within 800ms. |

### 4.2 Media Equipment Rental Centre

| # | Prop Name | Location | Visual Appearance | Interactive Animation | Return to Idle |
|---|---|---|---|---|---|
| 5 | **Counter Barcode Scanner in Cradle** | Counter Left Foreground `[-11.0, 0, 4.5]` | Ergonomic matte charcoal handheld optical barcode reader resting in a weighted black desktop cradle with silver charging contacts. | Clicking triggers a rapid dual-tone checkout beep and projects a horizontal red laser fan line across the desk plinth for 400ms. | Laser line fades out smoothly and scanner returns to resting standby with a soft green status LED. |
| 6 | **Stacked Heavy-Duty ATA Flight Cases** | Counter Back-Left Corner `[-12.0, 0, -6.0]` | Stack of two rugged ATA-300 flight cases constructed from 3/8" black textured ABS plywood, aluminum tongue-and-groove extrusions, heavy steel ball corners, and recessed butterfly twist latches. | Clicking rattles the top butterfly latch with a tactile metallic latch-jiggle. | Latch drops back flush into recessed pocket. |
| 7 | **Dymo Industrial Label Maker & Tape Spool** | Counter Right Foreground `[11.5, 0, 4.8]` | Classic cast-plastic embossing tape label maker with rotating character dial and a 2-inch strip of blue embossed vinyl tape reading "BW-VERIFIED" protruding from cutter slot. | Clicking depresses the stamping lever with a mechanical ratchet "CLICK-CHUNCK", dispensing an additional 0.25-inch tick of tape. | Lever releases upward to resting position. |
| 8 | **Equipment Return Inspection Clipboard** | Counter Back-Right Corner `[12.0, 0, -5.0]` | Heavy masonite clipboard with a sturdy serrated chrome spring clip securing a yellow 3-part carbonless "EQUIPMENT CONDITION REPORT" form and an attached ballpoint pen on a beaded chain. | Clicking rustles and lifts the top inspection sheet by 15° as if caught in a passing breeze with paper flutter audio-visuals. | Sheet settles flat back against the clipboard pad within 700ms. |

### 4.3 Christmas Fantasy

| # | Prop Name | Location | Visual Appearance | Interactive Animation | Return to Idle |
|---|---|---|---|---|---|
| 9 | **Steaming Ceramic Hot Chocolate Mug** | Hearth Left Foreground `[-10.5, 0, 4.5]` | Chunky hand-thrown ceramic mug finished in deep festive crimson glaze with raised white snowflake relief, filled with rich cocoa and three miniature toasted marshmallows. | Clicking causes the cocoa surface to ripple and emits a swirling cloud of GPU particle steam and floating golden cinnamon sparkles. | Steam subsides back to gentle rising curl over 1.5s. |
| 10 | **Illuminated Fraser Fir Pine Needle Garland** | Table Perimeter Upper Rim `[-12.0 to 12.0, 0.2, -7.0]` | Lush evergreen garland woven from fresh Fraser fir branches, natural pine cones, frosted red berries, and miniature satin gold spherical baubles wrapped with warm micro-fairy lights. | Clicking triggers a twinkling chase sequence along the fairy light string and gently sways the hanging baubles. | Lights return to a slow, steady warm ambient twinkle. |
| 11 | **Handcrafted Painted Wooden Nutcracker** | Hearth Back-Left Corner `[-12.0, 0, -6.0]` | 12-inch Bavarian wooden nutcracker with red soldier tunic, gold shoulder epaulets, painted white mustache, tall black drum hat, and functional lever-action jaw on the back. | Clicking actuates the rear lever to snap the wooden jaw twice with a crisp wooden "TOC-TOC" cadence. | Snaps firmly shut to rigid military salute posture within 500ms. |
| 12 | **Antique Burnished Brass Sleigh Bell Cluster** | Hearth Right Foreground `[11.0, 0, 4.5]` | Trio of spherical burnished brass jingle bells attached to a rich forest-green velvet hanging ribbon with brass ring eyelet. | Clicking gently swings the bell cluster with a delicate crystalline brass jingle chime. | Oscillation damps smoothly to rest in 900ms via pendulum physics. |

---

## 5. INDEPENDENT STAGE A BATTLEFIELD CAPACITY SPECIFICATION

The 3D presentation layer strictly mirrors the approved Stage A dynamic battlefield rules, with **completely independent capacity calculations for each player**:

### 5.1 Independent Side Capacity Rules
Each side (Player and Opponent) is evaluated independently based on its own authoritative engine battlefield state:
1. **Initial Minimum:** Each side begins with exactly 5 visible bay recesses (`width: 1.6 units`, `depth: 2.2 units`, `spacing: 0.25 units`). Total active width for 5 bays is `9.00 units`.
2. **Dynamic Expansion:** When a side deploys a character into its 5th bay (or higher), it reveals exactly one additional empty bay beyond its occupied units:
   $$\text{visibleSlotCount} = \min(10, \max(5, \text{occupiedCount} + 1, \text{maxOccupiedSlotIndex} + 1))$$
3. **Hard Maximum:** Neither side can ever expand beyond a hard ceiling of 10 bays (`18.25 units` width).
4. **Gap Preservation:** Occupied slot indices are preserved. The presentation never hides or collapses an occupied slot due to interior vacancies.
5. **Dynamic Contraction:** When characters clock out or are removed, a side's capacity contracts down to maintain one empty bay beyond its occupied units, but **never contracts below the minimum baseline of 5 bays**.
6. **Authoritative State Consumption:** The 3D presentation consumes `playerVisibleSlots` and `opponentVisibleSlots` directly from `VisualGameState` (`matchBridge.ts`). The 3D presentation layer **never invents or calculates its own gameplay capacity rules**.
7. **Camera Frustum Scaling:** The camera's capacity expansion factor $k$ is calculated from the wider of the two sides:
   $$k = 1.00 + 0.25 \cdot \frac{\max(\text{playerVisibleSlots}, \text{opponentVisibleSlots}) - 5}{5}$$
   This guarantees that both sides remain 100% visible without horizontal clipping, even when one player has expanded to 10 bays while the opponent remains at 5 bays.

---

## 6. ASSET PATHS & SOURCING STRATEGY

### 6.1 Complete Filesystem Inventory: Existing vs Proposed

The table below strictly distinguishes existing directories and assets from proposed directories and assets:

| Path | Category | Status in Filesystem | Description |
|---|---|---|---|
| `public/` | Directory | **EXISTING** | Static public asset root for Vite |
| `public/assets/` | Directory | **EXISTING** | Project assets parent directory |
| `public/assets/cards/` | Directory | **EXISTING** | Card visuals parent directory |
| `public/assets/cards/art/` | Directory | **EXISTING** | Directory containing 12 high-res card scans |
| `public/assets/cards/art/*.jpg` | Assets (12 files) | **EXISTING** | 12 existing 2D card art JPG binaries |
| `public/assets/board/` | Directory | **EXISTING** | Existing empty board asset directory |
| `public/assets/cards/frames/` | Directory | **EXISTING** | Existing empty frames asset directory |
| `public/assets/icons/` | Directory | **EXISTING** | Existing empty icons asset directory |
| `public/assets/models/` | Directory | **PROPOSED (Not Yet Created)** | Future root directory for 3D GLB models |
| `public/assets/models/props/` | Directory | **PROPOSED (Not Yet Created)** | Future directory for 12 corner prop GLB models |
| `public/assets/models/*.glb` | Assets | **PROPOSED (Future Gate 4)** | Arena chassis & card plinth GLB models |
| `public/assets/models/props/*.glb`| Assets (12 files) | **PROPOSED (Future Gate 4)** | 12 corner prop GLB models |
| `public/assets/textures/` | Directory | **PROPOSED (Not Yet Created)** | Future directory for PBR texture maps |
| `public/assets/textures/*.jpg` | Assets | **PROPOSED (Future Gate 4)** | Sandstone, brass roughness, parchment textures |
| `public/assets/audio/` | Directory | **PROPOSED (Not Yet Created)** | Future audio root directory |
| `public/assets/audio/sfx/` | Directory | **PROPOSED (Not Yet Created)** | Future SFX clips directory |

### 6.2 Artwork Preservation & Non-Destructive Access Guarantees
- **Static Built-In Card Artwork:** The 12 official card art scans in `public/assets/cards/art/` are immutable static files. Three.js accesses them strictly as read-only URLs (`/assets/cards/art/[card_id].jpg`) passed into `TextureLoader`. They are **never modified, re-compressed, overwritten, or renamed**.
- **User-Imported Artwork & Archive Records:** User-imported card scans and historical card artwork are stored in IndexedDB (`archive_records`, `archive_binaries`, `derived_thumbnails`). They are accessed through `cardArtworkManager.ts` by generating temporary, in-memory `blob:` object URLs (`URL.createObjectURL(blob)`). The 3D renderer binds these blob URLs into Three.js textures in memory without touching or mutating IndexedDB records or user storage.
- **Procedural Geometry Strategy:**
  - Tabletop plinth base: Three.js `BoxGeometry` with rounded chamfers.
  - Card plinths: Three.js `ExtrudeGeometry` with smooth chamfered edges.
  - Stat Badges: Procedural hexagonal and circular seals with dynamic canvas textures for numerals.
  - VFX Elements: Geodesic shield bubbles (`IcosahedronGeometry`), targeting bezier curves, and particle point clouds.
- **Environment Tooling Constraint:** **Nano Banana Pro is NOT available in the isolated local terminal environment.** All 3D assets will be sourced through:
  1. Native Three.js procedural geometry and extruded vector paths.
  2. Royalty-free open-standard glTF/GLB models placed directly into `public/assets/models/`.
  3. External asset generation tools executed by the user with explicit authorization and placed in the project assets directory.

---

## 7. MEASURABLE BROWSER-COMPATIBLE 60 FPS PERFORMANCE ACCEPTANCE SPECIFICATION

> [!NOTE]
> **TEST PROTOCOL SPECIFICATION ONLY:**
> This section specifies the rigorous verification protocol that will be executed during Gate 4. **No claim is made that 60 FPS is already achieved today**, as implementation has not begun.

### 7.1 Scope of Timestamp Measurements
- **Animation Callback Delta Clarification:** The timestamp delta $\Delta t_n = t_n - t_{n-1}$ received in a `requestAnimationFrame` callback measures the interval between browser animation frame callbacks dispatched by the browser event loop. It does **not** directly measure hardware GPU render-completion time or physical display scanout presentation time (which require vendor-specific profiling tools or non-standard WebGL extensions).

### 7.2 Independent Benchmark Categories
The performance acceptance protocol separates measurements into five distinct categories:

#### Category A: Animation Callback Interval & Estimated FPS
- High-resolution delta timestamps logged via `performance.now()` in `requestAnimationFrame`.
- Instantaneous estimated FPS is calculated as $1000 / \Delta t_n$.
- Frame deltas are accumulated into a circular ring buffer of 3,600 samples ($60\text{s} \times 60\text{ FPS}$).
- **Display Refresh Rate Accommodation:** On displays with $>60\text{Hz}$ refresh rates (e.g. 120Hz ProMotion), the benchmark verifies that render execution fits comfortably within the $16.67\text{ms}$ budget ($60\text{ FPS}$ equivalent).

#### Category B: Sustained Frame-Pacing & Pacing Thresholds
- **Idle Baseline (0.0s to 30.0s):**
  - Rolling 1-second average must sustain $\ge 58.0\text{ FPS}$.
  - The $55\text{ FPS}$ threshold corresponds to an animation callback interval $\Delta t > 18.18\text{ms}$.
  - **Consecutive Slow-Frame Rule:** An isolated scheduling delay (a single frame extending beyond $18.18\text{ms}$ due to an OS background thread interrupt) does **not** trigger a failure if it recovers on the next frame. A failure is triggered if $\ge 3$ consecutive frames exceed $18.18\text{ms}$ or if the 1-second rolling average drops below $55.0\text{ FPS}$.
- **Peak-Combat Stress (30.1s to 60.0s):**
  - Automated loop executing combat attacks, deployments, spell particle bursts, and camera trauma shakes.
  - Sustained rolling average must remain $\ge 58.0\text{ FPS}$.
  - No dropped frames below $50.0\text{ FPS}$ ($\Delta t > 20.00\text{ms}$).
  - At most 3 isolated frames between $50\text{ FPS}$ and $55\text{ FPS}$ ($18.18\text{ms} < \Delta t \le 20.00\text{ms}$).

#### Category C: JavaScript Execution Measurements
- When a DevTools performance profiler is attached, main-thread script execution time is tracked via `performance.measure()`. Target script execution ceiling is $\le 8.0\text{ms}$ per frame allocation for rendering logic.

#### Category D: Three.js Resource-Disposal Measurements
- To account for renderer-owned internal shader programs or utility textures, resource cleanup is measured against a pre-mount baseline:
  - Record pre-mount baseline: `baselineGeometries = renderer.info.memory.geometries`, `baselineTextures = renderer.info.memory.textures`.
  - Upon scene unmount and disposal, verify scene-owned resource cleanup against that baseline:
    $$\Delta\text{Geometries} = \text{renderer.info.memory.geometries} - \text{baselineGeometries} = 0$$
    $$\Delta\text{Textures} = \text{renderer.info.memory.textures} - \text{baselineTextures} = 0$$
  - Absolute zero is **not** required if the persistent WebGL renderer instance maintains shared internal state.

#### Category E: Browser-Supported Memory Telemetry
- **Chromium (Chrome/Edge):**
  - Captures `performance.memory.usedJSHeapSize` at $0\text{s}$, $30\text{s}$, and $60\text{s}$.
  - Maximum allowable heap growth is $\le 120\text{MB}$ over 60 seconds; memory must stabilize back to baseline ($\pm 10\text{MB}$) after unmount.
  - Script-driven forced garbage collection is **not** assumed (no `window.gc()`).
- **WebKit (Safari) & Gecko (Firefox):**
  - `performance.memory` is non-standard and undefined. The benchmark explicitly logs `JS_HEAP: UNAVAILABLE (Safari/WebKit)` rather than failing the run or fabricating data.
  - Memory health in Safari is confirmed through Category D Three.js disposal audits and DOM detached-node verification.
- **WebGL Hardware Telemetry:**
  - In Safari or browsers masking `WEBGL_debug_renderer_info`, the benchmark logs `gl.getParameter(gl.RENDERER)` and explicitly records `GPU_HARDWARE: MASKED_BY_BROWSER_POLICY` without failing.

### 7.3 Five Consecutive Runs Evaluation Protocol
1. The test suite executes **5 consecutive runs**, each running the full 60-second cycle (30s idle + 30s combat).
2. A **5-second idle cooldown** is observed between runs to allow browser event loops to stabilize naturally.
3. **Pass Requirement:** All 5 runs must independently satisfy all Category A, B, and D criteria. Any single run failure fails the gate.

### 7.4 Automated Performance Fallback Trigger
If the renderer detects sustained frame drops below $45\text{ FPS}$ for more than 3 consecutive seconds:
1. Automatically lowers canvas DPR from 2.0 to 1.0.
2. Disables dynamic contact shadows and simplifies particle emitter density.
3. If performance remains below 50 FPS, displays a non-intrusive HUD toast recommending a seamless one-click switch to the high-performance 2D view (`BattlefieldScreen.tsx`).

---

## 8. CANONICAL TERMINOLOGY AUDIT

## 8. CANONICAL GAME TERMINOLOGY & CLASSIFICATION AUDIT

All terminology across this plan adheres strictly to the canonical project vocabulary established and finalized in Stage T.

### 8.1 Canonical Player-Facing Terminology (Stage T Mandate)

The following terms are the sole canonical, player-facing terminology for BOOKING WARS:

| Category | Canonical Terminology | Usage in 3D Architecture Plan | Anti-Confusion & Presentation Rule |
|---|---|---|---|
| **Card Type** | **Character** | Generic card type for minion and hero units. | `cardType === 'CHARACTER'`. Minions occupy battlefield bays; Supervisors represent hero players. |
| **Card Type** | **Incident** | One-shot tactical card resolving immediate effects. | `cardType === 'INCIDENT'`. Deploys directly to Breakroom; triggers instantaneous board/queue effects. |
| **Card Type** | **Equipment** | Attachable items modifying host character stats. | `cardType === 'EQUIPMENT'`. Attached to target friendly Character; occupies slot attachment array. |
| **Card Type** | **Policy** | Persistent departmental directives in policy alcove. | `cardType === 'POLICY'`. One active policy per player at a time; modifies ongoing game rules. |
| **Subtype** | **Work Study** | Eligible student minions deployed to tactical bays. | `subtype === 'WORK_STUDY'`. Eligible for Helping Hand and Timbits. Not all Characters are Work Studies. |
| **Subtype** | **Faculty** | Academic guest lecturers / professors (e.g. Prof. Hendershot). | `subtype === 'FACULTY'`. Non-Work-Study Character; ineligible for Helping Hand. |
| **Subtype** | **Supervisor** | Commanding hero unit representing player/opponent. | `subtype === 'SUPERVISOR'`. Hero character; ineligible for Helping Hand. |
| **Core Stat** | **Attack** | Raised hexagonal brass stat badge on 3D minion plinths. | Canonical combat power. Never Efficiency. |
| **Core Stat** | **Health** | Crimson ruby wax stat seal on 3D minion plinths. | Canonical damage capacity. Never Stamina. |
| **Core Resource** | **Player Health** | Hero portrait status indicator and direct attack target. | Canonical hero life total (starts at 30). Never Morale or Supervisor Morale. |
| **Core Resource** | **Shift** | Crystal cluster count (1–10) flanking hero portraits. | Canonical spendable energy resource. Never Energy. |
| **Card Attribute** | **Shift Length** | Crystal cost displayed in card top-left facet. | Shift cost required to play or queue a card. |
| **Turn Phase** | **Shift Start** | Phase 1 of player turn. | Triggers resource refresh and crystal refill. |
| **Turn Phase** | **Clock Out** | Phase 5 of player turn. | Triggers stat clamp, temporary buff expiry, and cleanup. |

### 8.2 Webco Display Terminology Audit & Source Evidence

The term "Webco" has been investigated across the codebase to determine its authoritative status:

1. **Card Definitions (`CARD_LIBRARY` in `src/ui/mock_controller.ts`):**
   - Built-in cards (e.g. `bw-c-005` *Projector Bulb Catastrophe*, `bw-c-014` *Dark Roast on the Soundcraft*, `bw-c-017` *Double-Booked Studio 4B*, `bw-c-018` *Overdue Equipment Red Notice*, `bw-c-022` *Emergency Coffee Stash*) are defined strictly with:
     ```ts
     cardType: 'INCIDENT'
     ```
   - The string `"Webco"` does **not** appear in any card definition or template identifier in `CARD_LIBRARY`.
2. **Game Engine & Turn Manager (`src/engine/`):**
   - The engine strictly recognizes `cardType === 'INCIDENT'`, dispatches actions via `PLAY_INCIDENT`, executes resolution via `beginIncidentResolution`, and validates via `isIncidentCard`.
   - The string `"Webco"` is completely absent from all engine files (`state.ts`, `rules.ts`, `turn_manager.ts`, `abilities.ts`).
3. **Player-Facing UI Rendering (`src/ui/`):**
   - In `src/ui/components/CardView.tsx` (lines 102–109), an ad-hoc display mapping function exists:
     ```ts
     export const getCardTypeDisplayName = (cardType: CardType, includeSpellHint = false): string => {
       switch (cardType) {
         case 'CHARACTER': return 'Work Study';
         case 'INCIDENT': return includeSpellHint ? 'Webco (spell)' : 'Webco';
         case 'EQUIPMENT': return 'Equipment';
         case 'POLICY': return 'Policy';
         default: return cardType;
       }
     };
     ```
   - This mapping renders `"Webco"` on the physical card badge in `CardView.tsx` (line 265) and `"Webco (spell)"` in `CardInspectorModal.tsx` (line 104) and `CreatePlayableCardModal.tsx` (line 281).
4. **Interface Inconsistencies:**
   - The current UI does not use "Webco" consistently:
     - `CardView.tsx:265`: Renders `"Webco"`.
     - `CardInspectorModal.tsx:104`: Renders `"Webco (spell)"`.
     - `BattlefieldScreen.tsx:1036`: Renders toast notification: `"Webco incidents and Policies can only be authorized..."`.
     - `BattlefieldScreen.tsx:1473`: Renders ceremony banner comment: `"Policy / Incident Authorization Ceremony Banner"`.
     - `BattlefieldScreen.tsx:1781`: Renders banner condition: `selectedHandCard.cardType === 'INCIDENT'`.
     - `CommandCenterScreen.tsx:771`: Renders guide text: `"Deploy Work Study cards, cast Webco spells, attach Equipment..."`.
     - `CommandCenterScreen.tsx:876`: Renders rule text: `"APNAP rule applies if a Webco incident advances both players' queues."`.
5. **Architectural Determination & Director Flag:**
   - Because "Webco" is an ad-hoc, inconsistently rendered UI display label and is entirely absent from card definitions and the engine, it is **not** declared canonical.
   - The canonical card type is **Incident** (with secondary descriptive context as **Incident (spell)** or **Spell** where appropriate in player guidance).
   - > [!IMPORTANT]
     > **Open Decision Flagged for the Director:** Whether the player-facing display badge should be formally unified to **"Incident"**, **"Incident (spell)"**, or retained as the thematic department label **"Webco"** across all UI screens is flagged as an open branding decision for the Director. For the 3D presentation layer, all data structures, telemetry, and shader adapters bind strictly to the authoritative `INCIDENT` type.

### 8.3 Internal Legacy Implementation Details (Strictly Separated)

To guarantee 100% backward compatibility with serialized user-saved decks, IndexedDB archive records, and pre-existing engine tests without altering gameplay mechanics, the following internal aliases exist in code:

| Legacy Field / Alias | Canonical Replacement | Location & Mechanism | Rule / Boundary Enforcement |
|---|---|---|---|
| `card.stamina`, `card.maxStamina` | `card.health`, `card.maxHealth` | `reapplyPropertyDescriptors()` in `src/engine/abilities.ts`, `src/ui/types.ts` | **Internal implementation detail only.** Synchronized via reactive getters/setters. Never exposed in 3D UI, HUD, tooltips, or player text. |
| `card.efficiency` | `card.attack` | `reapplyPropertyDescriptors()` in `src/engine/abilities.ts`, `src/ui/types.ts` | **Internal implementation detail only.** Synchronized via reactive getters/setters. Never exposed in 3D UI, HUD, tooltips, or player text. |
| `player.morale`, `player.maxMorale` | `player.playerHealth`, `player.maxPlayerHealth` | `PlayerStateView` in `src/ui/types.ts`, `src/engine/state.ts` | **Internal implementation detail only.** Synchronized via state projection in `matchBridge.ts`. Never exposed in 3D UI, HUD, tooltips, or player text. |

These legacy fields are strictly internal implementation details. They must **never** be presented to players or documented as alternative game terminology.

---

## 9. EXACT PROPOSED FILE STRUCTURE (GATE 4 TARGET)

All 3D presentation code will be strictly isolated in `src/ui/components/battlefield3d/`:

```
src/ui/components/battlefield3d/
├── Battlefield3DErrorBoundary.tsx   # WebGL error boundary and automatic 2D fallback
├── Battlefield3DCanvas.tsx          # Root R3F Canvas and responsive wrapper
├── CameraRig.tsx                    # High-angle 58° camera and trauma shake controller
├── TabletopPlinth.tsx               # Procedural sandstone/wood dynamic 10-bay arena
├── MinionPlinth3D.tsx               # 3D Minion card, bevel frame, and stat badges
├── HandFan3D.tsx                    # Arc fan of 3D player cards in foreground
├── BookingQueue3D.tsx               # Conveyor belt queue tickets in perspective
├── TargetingArc3D.tsx               # Quadratic bezier targeting arrow with reticle
├── VFXController3D.tsx              # Shaders, golden shields, hits, and heal sparkles
├── themes/
│   ├── FilmStudioTheme.tsx          # 4 Soundstage props, lighting grid, cables
│   ├── RentalCentreTheme.tsx        # 4 Counter props, scanner, road cases
│   └── ChristmasFantasyTheme.tsx    # 4 Festive props, garland, mugs, bells
└── adapters/
    ├── useBattlefield3DState.ts     # Presentation hook from VisualGameState
    └── actionBridge3D.ts            # Dispatches standard engine actions
```

---

*End of Revised PLAN.md — Submitted for Gate 3 Architectural Acceptance.*
