# BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
# GATE 4B: FULL 3D BATTLEFIELD TRANSFORMATION PLAN (`GATE4B_PLAN.md`)

**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Governing Documents:** `AGENTS.md`, `MULTI_AGENT_ENGINEERING_PROTOCOL.md`, accepted `PLAN.md`  
**Current Gate:** Gate 4A ACCEPTED  
**Status:** ARCHITECTURAL & IMPLEMENTATION SPECIFICATION — PLANNING ONLY  
**Date:** 2026-11-19  

> [!IMPORTANT]
> **GATE 4B PLANNING SPECIFICATION ONLY — NO IMPLEMENTATION AUTHORIZED**  
> This document specifies the comprehensive architectural, visual, mathematical, and staged engineering plan for the complete 3D battlefield transformation of BOOKING WARS. In strict accordance with project directives, **no source code has been modified, no dependencies installed, and no live game systems altered**.

---

## 1. EXECUTIVE SUMMARY & CURRENT VISUAL DEFICIENCIES

Gate 4A successfully established the technical 3D rendering pipeline: React Three Fiber (`@react-three/fiber`), Three.js (`three`), hardware context-loss interception with `event.preventDefault()`, bounded recovery (`MAX_RETRIES = 3`), and a basic sandstone tabletop plinth with independent 5-to-10 bay scaling.

However, as revealed by visual inspection and the reference screenshot (`/mnt/data/Screenshot 2026-11-19 at 2.44.29 PM.png` / `gate4a_context_loss_and_pacing_verification.png`), the current presentation is completely inadequate as a finished, premium collectible card game. 

### Key Deficiencies Identified:
1. **Distant Miniature Board:** The battlefield plinth appears tiny and distant, occupying only ~18% of the viewport area.
2. **Vast Empty Void:** Over 80% of the screen is dead, black space devoid of lighting, depth, or context.
3. **No Environmental Context:** The diorama floats in an infinite black void with zero representation of the Humber Booking Centre, soundstages, or rental warehouses.
4. **Missing Character Representations:** Deployed characters on the battlefield are represented only by flat, empty grey/slate box bays. Card illustrations, character names, Attack/Health values, and department colors are completely absent in 3D.
5. **Missing Equipment Visuals:** Attached equipment cards are completely invisible in the 3D scene.
6. **Disconnected 2D Card Fan:** The player's hand remains a flat 2D CSS-transformed HTML overlay awkwardly hovering at the bottom of the screen.
7. **Clipped Hero Portraits:** Hero portraits (Maya and Dave) are flat 2D HUD components that overlap the arena plinth and clip into the top/bottom viewport margins.
8. **Crowded, Competing HUD:** Shift gems, deck counts, and turn controls crowd into the board area without dimensional anchoring.
9. **Exposed Developer Controls:** Developer telemetry buttons (`PERF`, `LOSE WEBGL`, `RESTORE WEBGL`, and raw JSON dumps) clutter the player-facing interface.
10. **Lack of CCG Polish:** The scene lacks tactile physicality, satisfying combat impacts, dynamic lighting, and the distinct thematic charm of the broadcast-production world.

Gate 4B transforms this bare technical foundation into a world-class, premium CCG battlefield combining the physical depth and polish of Hearthstone/MTG Arena with the unique broadcast-production identity of the Humber Booking Centre.

---

## 2. DETAILED REFERENCE SCREENSHOT ASSESSMENT

Inspection of `/mnt/data/Screenshot 2026-11-19 at 2.44.29 PM.png` confirms ten specific visual failures:

```
+-------------------------------------------------------------------------------+
| [DECK] [3D ARENA] [PERF] [LOSE WEBGL] [RESTORE] [JSON]  <-- Exposed Dev HUD  |
|                         [ SUPERVISOR MAYA (30 HP) ]     <-- Overlapping Top   |
|                                                                               |
|       ...................................................                     |
|       :           EMPTY BLACK VOID (>80% SCREEN)        :                     |
|       :                                                 :                     |
|       :        +-----------------------------+          :                     |
|       :        |  TINY 3D PLINTH (~18% AREA) |          :                     |
|       :        |  [ ][ ][ ][ ][ ] (Opponent) |          :                     |
|       :        |  ========================== |          :                     |
|       :        |  [ ][ ][ ][ ][ ] (Player)   |          :                     |
|       :        +-----------------------------+          :                     |
|       :                                                 :                     |
|       :.................................................:                     |
|                                                                               |
|   [TECHNICIAN DAVE (30 HP)]                                                   |
|   +---------------------------------------------------------+                 |
|   |  FLAT 2D CARD FAN (OVERLAID OVER BOTTOM OF SCREEN)     |                 |
|   +---------------------------------------------------------+                 |
+-------------------------------------------------------------------------------+
```

1. **Extreme Camera Distance:** Camera position at `(0, 12, 7.5)` creates an optical distance of $\approx 14.15$ units from the center, rendering the $10.5 \times 8.5$ unit plinth as a tiny central stamp.
2. **CSS Layout Constraint:** In `BattlefieldScreen.tsx`, the 3D Canvas is wrapped in `<div className="relative w-full max-w-5xl mx-auto ...">`, artificially restricting the canvas width to 1024px and letterboxing the sides with black bars on standard 1080p and 1440p displays.
3. **Empty Bay Cuboids:** `TabletopPlinth.tsx` renders static boxes with simple mesh standard materials. When a slot is occupied (`isOccupied: true`), it merely changes the box color from `#1e293b` to `#334155`.
4. **Zero Equipment Footprint:** The slot renderer ignores `equipmentSlots` entirely.
5. **Hand/Board Disconnect:** The player's cards sit in an HTML DOM container (`HandFan`) that is completely isolated from Three.js scene lighting, cast shadows, and 3D depth.
6. **Hero Portrait Clipping:** The 2D hero alcove frames have negative vertical margins (`-mb-3`, `-mt-4`) that visually collide with the 3D canvas boundary.
7. **Resource Meter Stacking:** Shift crystals, deck counts, and turn buttons are distributed across mismatched 2D toolbars.
8. **Dev Buttons in Player View:** Four test buttons (`btn-3d-perf`, `btn-simulate-context-loss`, `btn-restore-context`, `#gate4a-perf-telemetry`) sit directly beside the view toggle in the production header.
9. **Flat Lighting:** The three-point light setup illuminates the center plinth but leaves the periphery completely pitch black.
10. **Missing Environmental Themes:** Neither Film Studio, Rental Centre, nor Holiday Centre environmental geometry exists in the scene graph.

---

## 3. CURRENT ARCHITECTURE ASSESSMENT (SOURCE AUDIT)

A comprehensive audit of `src/ui/components/battlefield3d/` and related files reveals the following architectural baseline:

### 3.1 What Works Well (Preserve in Gate 4B):
- **`Battlefield3DCanvas.tsx`:** Clean R3F pipeline, shadow map configuration (`PCFSoftShadowMap`), correct `webglcontextlost` event trapping with `e.preventDefault()`, and high-resolution rAF performance pacing telemetry.
- **`Battlefield3DErrorBoundary.tsx`:** Robust React error trapping with container-level DOM event listeners and bounded retry threshold (`MAX_RETRIES = 3`).
- **`useBattlefield3DState.ts`:** Strictly read-only state adapter. Immutably projects `VisualGameState` into presentation state, independently computing 5-to-10 capacity per side.
- **`actionBridge3D.ts`:** Strict action isolation. Formats and validates user intents into engine action payloads without mutating rules.
- **2D Fallback Mat:** The classic 2D board in `BattlefieldScreen.tsx` remains 100% functional and tested.

### 3.2 What Must Be Architecturally Refactored:
- **Canvas Viewport Expansion (`BattlefieldScreen.tsx`):** The 3D Canvas must break out of `max-w-5xl` to become a full-bleed background viewport (`w-full h-full absolute inset-0`), with HUD elements floating gracefully on top.
- **Camera Rig Mathematics (`CameraRig.tsx`):** Recalibrate camera base position from `(0, 12, 7.5)` to `(0, 7.5, 4.686)` (~40% closer), locking the exact 58° pitch angle ($\arctan(7.5 / 4.686) = 57.9946^\circ \approx 58^\circ$) while expanding plinth viewport occupancy to 72–75%.
- **Plinth Component Hierarchy (`TabletopPlinth.tsx`):** Replace monolithic box rendering with modular child components: `MinionPedestal`, `EquipmentBadge`, `TacticalBaySocket`, and `DynamicBaySlider`.
- **Developer UI Isolation:** Move dev controls into a collapsible drawer activated only by URL parameter `?debug3d=1` or backtick key (`` ` ``).

---

## 4. PROPOSED TARGET VISUAL EXPERIENCE

The target experience for BOOKING WARS blends:
1. **Tactile Physical Tabletop CCG (Hearthstone / MTG Arena Benchmark):**
   - Solid, heavy sandstone diorama chassis with warm brushed-brass trim.
   - Recessed velvet/felt combat surface with soft contact shadows.
   - Minions stand as sculpted, dimensional illustrated card pedestals with raised metallic rims, high-contrast Attack/Health stat medallions, and dynamic status auras.
   - Equipment cards snap onto minion flanks as physical brass badge sockets.
   - Dynamic 5-to-10 bay expansion slides out mechanically from the plinth chassis.
2. **Humorous Broadcast-Production Identity:**
   - Believable, highly atmospheric production environments (Film Studio Soundstage, Media Equipment Rental Centre, and Christmas Holiday Booking Centre).
   - The diorama is anchored inside a full room enclosure: ceiling lighting grids, c-stands, flight cases, acoustic panels, and warm studio lighting.
   - Pure visual easter egg corner props (4 per theme, 12 total) that react mechanically to user clicks without disruptive audio.
3. **Seamless Screen Composition:**
   - 3D arena commands 72–75% of vertical screen height.
   - Player hand rests as a docked, perspective-tilted 3D fan in the foreground.
   - Hero command pedestals (Maya and Dave) are embedded directly into the north and south plinth rims with physical health dials and shift gem sockets.

---

## 5. CAMERA & BATTLEFIELD COMPOSITION

### 5.1 Mathematical Camera Specifications

```
                       Eye Position (0, 7.5, 4.686)
                                 /|
                                / |
                               /  | y = 7.5
                              /   |
               θ = 57.99°    /    |
             (arctan 7.5/4.686)   |
             +--------------------+
             Plinth Center (0, 0, 0)
                     z = 4.686
```

- **Pitch Angle:** Strictly locked at 58 degrees:
  $$\theta = \arctan\left(\frac{y}{z}\right) = \arctan\left(\frac{7.5}{4.686}\right) = 57.9946^\circ \approx 58^\circ$$
- **Camera Base Position:** `(0, 7.5, 4.686)` for base 5-bay configuration.
- **Look-At Target:** `(0, 0, 0)` (center divider of the tabletop plinth).
- **Field of View (FOV):** 46 degrees (vertical FOV).
- **Screen Fill Factor:** Central battlefield occupies **72% to 76%** of vertical viewport height at 16:9 aspect ratio, leaving ~12% for the bottom hand tray and ~14% for the top opponent hero bar.

### 5.2 Dynamic Capacity Scaling
As combatant bays expand from 5 to 10 independently:
- $C_{max} = \max(C_{player}, C_{opponent})$ (range 5 to 10).
- Capacity compensation factor:
  $$k_{cap} = 1.0 + (C_{max} - 5) \times 0.08$$
- Scale coordinates proportionally to preserve constant 58° angle:
  $$y_{target} = 7.5 \times k_{cap}, \quad z_{target} = 4.686 \times k_{cap}$$
- For 10 bays ($C_{max} = 10$): $k_{cap} = 1.40 \rightarrow y = 10.5, z = 6.56$.

### 5.3 Aspect Ratio & Window Bounds Compensation
- For window aspect ratios $A = \frac{\text{width}}{\text{height}}$:
  $$k_{aspect} = \max\left(1.0, \frac{1.60}{A}\right)$$
- Full scale factor: $k_{total} = k_{cap} \times k_{aspect}$.
- Clamped responsive support: Guaranteed zero clipping down to **1024 × 768** (4:3) and up to **3440 × 1440** (21:9 ultrawide).

### 5.4 Camera Trauma System (Physical Micro-Shake)
- On direct attacks or lethal minion clashes, a physical rotational/translational trauma impulse is injected:
  $$\text{offset}_x = (\text{random} - 0.5) \times \text{trauma}^2 \times 0.25$$
- Damped smoothly via exponential decay ($e^{-8t}$) over 250ms, delivering satisfying tactical weight without disorienting players.

---

## 6. CHARACTER & EQUIPMENT PRESENTATION ARCHITECTURE

### 6.1 Deployed Character Pedestal (`MinionPedestal.tsx`)
Each deployed character is rendered as a dimensional 3D illustrated card medallion:
- **Chassis:** Bevelled octagonal stone/metal plinth ($1.4 \times 0.2 \times 1.9$ units).
- **Artwork Inlay:** Recessed front plane mapping the card's official high-resolution illustration (`imageUrl` or resolved template scan).
- **Department Frame Trim:** Sculpted metallic rim color-coded to the card's department:
  - **Student / TECH:** Cyan / Electric Blue metallic trim (`#06b6d4`, roughness 0.35, metalness 0.8).
  - **Tech / ADMIN:** Amber / Warm Gold metallic trim (`#f59e0b`, roughness 0.3, metalness 0.85).
  - **Anti Workstudy / FACILITIES:** Crimson / Rose metallic trim (`#e11d48`, roughness 0.4, metalness 0.7).
  - **CHAOS:** Violet / Purple metallic trim (`#a855f7`, roughness 0.3, metalness 0.75).
  - **1/1:** Iridescent Dark Slate / Brass trim (`#64748b`, roughness 0.5, metalness 0.6).
- **Attack Medallion (Bottom-Left):**
  - Sculpted brass shield badge with embossed high-contrast numerals.
  - Base color: Crimson `#dc2626` background with bold white typography.
  - Green glow when buffed; red pulse when debuffed.
- **Health Medallion (Bottom-Right):**
  - Sculpted heart/crystal badge with embossed high-contrast numerals.
  - Base color: Emerald `#16a34a` background with bold white typography.
  - Red pulse upon taking damage; green spark burst upon healing.
- **Stamina Buffer Shield:**
  - When `staminaBuffer > 0`, a secondary glowing blue energy ring surrounds the Health medallion with `+X BUF` text.
- **Status Aura Rings:**
  - **Guard / Taunt:** Heavy carved stone barricade trim around the pedestal base.
  - **Rush / Charge:** Pulsing amber energy sparks emitting from the base.
  - **Silenced:** Desaturated grey texture with stone padlock icon; abilities dimmed.

```
       +-----------------------------------+
       | [DEP]   CHARACTER NAME            |
       | +-------------------------------+ |
       | |                               | |
       | |       CARD ARTWORK SCAN       | |
       | |     (High-Res Illustrated)    | |
       | |                               | |
       | +-------------------------------+ |
       | [ATK: 3]              [HP: 4]     |
       +-----------------------------------+
           \__ [EQUIPMENT BADGE] (Lateral Socket)
```

### 6.2 Equipment Representation (`EquipmentBadge.tsx`)
- **Lateral Socket Attachment:** Equipment cards do not occupy battlefield bays. Instead, they attach to the right flank of the host minion pedestal.
- **Visual Form:** A sculpted circular brass badge ($0.45 \times 0.45 \times 0.08$ units) displaying the equipment artwork thumbnail with an ornate brass bezel.
- **Multiple Attachments:** Up to 3 equipment badges stack vertically along the right flank with clean spacing.
- **Interactive Tooltip:** Hovering over an equipment badge elevates it slightly and displays a high-contrast floating card popover detailing equipment name, stat bonuses, and ability text.
- **Detachment/Destruction:** When a character clocks out or equipment is destroyed, the badge detaches with a mechanical uncoupling spark puff.

### 6.3 Empty vs Occupied Bays & Dynamic Capacity (`TacticalBaySocket.tsx`)
- **Empty Bay State:** A subtly glowing, recessed brass bezel tray set flush into the plinth felt, with faint department corner brackets.
- **Hover/Target State:** When dragging a card or selecting an attack target, valid bays illuminate with a vibrant gold halo (`#fbbf24`), while invalid bays dim.
- **Dynamic 6–10 Bay Slider:** When a player's capacity exceeds 5, additional bay sockets emerge smoothly from the outer plinth flanks via animated lateral translation ($x$-axis slide over 400ms with ease-out cubic interpolation).

---

## 7. CARD & HAND PRESENTATION ARCHITECTURE

### 7.1 Docked 3D Floating Fan (`HandFan3D.tsx`)
- **Positioning:** Grounded at the bottom foreground of the 3D viewport ($y = -2.8, z = 6.2$), angled upward at 22° toward the camera.
- **Card Geometry:** Dimensional thin cuboids ($1.3 \times 0.04 \times 1.95$ units) with rounded corners and double-sided materials (front illustration, back card backing).
- **Physical Hand Arch:** Cards are arranged along a gentle cylindrical curve:
  $$x_i = (i - (N - 1) / 2) \times \text{spacing}, \quad \text{rot}_z = -(i - (N - 1) / 2) \times 2.8^\circ$$
- **Hover Physics:**
  - Hovering a card lifts it $0.8$ units along the $y$-axis, rotates it flat facing the camera ($\text{rot}_x = 0, \text{rot}_z = 0$), scales it by $1.25\times$, and casts a soft dynamic drop shadow onto adjacent cards.
- **Drag-to-Play Flow:**
  - Clicking and dragging a card lifts it onto a raycasted intersection plane above the tabletop plinth.
  - An animated luminous targeting arc projects from the card to the nearest valid battlefield bay socket.
  - Releasing over a valid bay dispatches `onPlayCard(cardId, slotIndex)` through `actionBridge3D`. Releasing elsewhere triggers an elastic spring return back to hand.

---

## 8. HEROES & HUD INTEGRATION

### 8.1 Physical Command Pedestals (`HeroCommandPedestal.tsx`)
Rather than detached 2D overlays that obscure the board, hero portraits are integrated directly into the physical plinth structure:
- **Opponent Command Pedestal (North Rim):**
  - Sculpted stone alcove embedded into the center-rear plinth edge ($z = -4.2$).
  - Features Supervisor Maya’s illustrated portrait with red supervisor banners.
  - **Mechanical Health Counter:** Physical 3D brass tumblers displaying `30 / 30 Player Health`. At $\le 10$ HP, red warning illumination pulses beneath the counter.
  - **Shift Crystals:** Miniature faceted blue crystals set into a brass rail indicating opponent available/total shift gems.
- **Player Command Pedestal (South Rim):**
  - Sculpted stone alcove embedded into the center-front plinth edge ($z = 4.2$).
  - Features Technician Dave’s illustrated portrait with blue technician banners.
  - Mirrored mechanical health counter and crystal rail.
- **Direct Attack Targeting:** Clicking a friendly minion and dragging to the Opponent Hero pedestal highlights the alcove with a red targeting reticle when no opposing Guard characters protect it.

### 8.2 Clean Floating HUD (`BattlefieldHUD3D.tsx`)
- **Phase & Turn Control:** A heavy brass mechanical lever button floating at the right flank of the plinth: "START SHIFT" (End Turn). Illuminates in green during the player's turn; displays "SUPERVISOR SHIFT" during opponent turn.
- **Booking Queue Ticket Rail:** An industrial brass ticket rail mounted at the left flank of the plinth, displaying queued incident/character tickets with turn counters.
- **Deck & Discard Piles:** Physical 3D card decks resting on the left and right sideboards, showing real card counts that deplete as cards are drawn.

---

## 9. THREE APPROVED ENVIRONMENT DESIGNS

Each environment is built as a complete 3D diorama enclosure wrapping around the central battlefield:

```
+-------------------------------------------------------------------------------+
|                        CEILING LIGHTING & CABLE GRID                         |
|   [Corner Prop 1]                                           [Corner Prop 2]  |
|                                                                               |
|   =========================================================================   |
|   |                       NORTH WALL BACKGROUND                           |   |
|   |                 (Themed Room Environment Enclosure)                   |   |
|   =========================================================================   |
|                                                                               |
|                   [OPPONENT COMMAND PEDESTAL: MAYA]                           |
|       +-------------------------------------------------------+               |
|       |         OPPONENT COMBAT BAYS (5 to 10 SLOTS)          |               |
|   [L] | ================= BRASS DIVIDER ===================== | [R]           |
|  PROP |         PLAYER COMBAT BAYS (5 to 10 SLOTS)            | PROP          |
|       +-------------------------------------------------------+               |
|                    [PLAYER COMMAND PEDESTAL: DAVE]                            |
|                                                                               |
|   [Corner Prop 3]                                           [Corner Prop 4]  |
|                         [DOCKED 3D HAND FAN]                                 |
+-------------------------------------------------------------------------------+
```

### 9.1 Theme 1: Film Studio Soundstage (`SoundstageEnvironment.tsx`)
- **Atmosphere:** Dark, professional broadcast production soundstage with high acoustic ceilings and industrial equipment.
- **Walls & Floor:** Matte charcoal soundproof acoustic wedge foam panels (`#18181b`), concrete floor with yellow-and-black hazard caution tape bordering the arena plinth.
- **Ceiling Grid:** Heavy structural steel truss pipe grid overhead with hanging cables, safety chains, and studio spotlights.
- **Perimeter Dressing:** Heavy C-stands with sandbags, wheeled monitor playback carts, flight cases, and gaffer tape rolls resting on side surfaces.
- **Lighting Palette:** Warm tungsten key lighting ($3200\text{ K}$, `#fef3c7`), cool daylight rim lighting ($5600\text{ K}$, `#bae6fd`), and soft amber plinth fill.

### 9.2 Theme 2: Media Equipment Rental Centre (`RentalCentreEnvironment.tsx`)
- **Atmosphere:** The central Humber Booking Centre cage counter where chaos meets institutional bureaucracy.
- **Walls & Floor:** Industrial metal mesh security cages, tall warehouse pallet racks stacked with labelled black Pelican flight cases, pegboards with hanging cables.
- **Countertop Surround:** Heavy worn laminate check-out counter with brass edge guards, barcode scanners, and clipboard clip racks.
- **Perimeter Dressing:** Queue stanchions with red velvet ropes, return chutes, label printers, and a glowing LED booking schedule display on the back wall.
- **Lighting Palette:** Cool fluorescent ceiling troffers ($4500\text{ K}$, `#e2e8f0`) accented by warm desk task lamps and amber indicator LEDs.

### 9.3 Theme 3: Christmas-Themed Fantasy Battlefield (`HolidayCentreEnvironment.tsx`)
- **Atmosphere:** The Humber Booking Centre transformed for the annual holiday shift crunch with cozy seasonal warmth.
- **Walls & Floor:** Dark wood-panelled studio walls draped with lush pine evergreen garlands, frosted window panes in the distance with gentle animated falling snowflakes.
- **Ceiling Grid:** Multicolored fairy string lights woven through the overhead truss pipes, casting warm sparkling highlights.
- **Perimeter Dressing:** Stacks of festive gift packages with gold satin ribbons, a warm brick fireplace hearth glowing in the background, holiday wreaths, and a desktop snowglobe.
- **Lighting Palette:** Warm golden firelight ($2400\text{ K}$, `#fed7aa`), emerald and ruby accent lights, and soft cool window moonlight.

---

## 10. TWELVE CORNER PROP CONCEPTS (FOUR PER THEME)

Per user directive, all 12 corner props operate as **Pure Visual Easter Eggs (no audio)**. Each features a distinct, satisfying 1-click mechanical micro-reaction with physical recoil, spring bounce, or lighting cycle:

### 10.1 Film Studio Soundstage Props
1. **Top-Left: Dual Studio Spotlights (`StudioSpotlightsProp.tsx`)**
   - *Visual Form:* Heavy studio Fresnel lamp heads on a steel pipe mount with adjustable barn doors.
   - *Interaction:* Clicking cycles barn doors open/shut with mechanical damper bounce and cycles gel filter color: Tungsten Warm (`#fef3c7`) $\rightarrow$ Cool Blue (`#38bdf8`) $\rightarrow$ Lavender (`#c084fc`).
2. **Top-Right: Soundstage "ON AIR / RECORDING" Sign (`OnAirSignProp.tsx`)**
   - *Visual Form:* Vintage rectangular wall-mounted studio sign with glowing white lettering in a red metal housing.
   - *Interaction:* Clicking toggles between steady red glow, rapid warning pulse, and dimmed "OFF AIR" state.
3. **Bottom-Left: Director's Clapperboard & Megaphone (`ClapperboardProp.tsx`)**
   - *Visual Form:* Wooden black-and-white chevron clapperboard resting on a sandbagged C-stand next to a vintage megaphone.
   - *Interaction:* Clicking snaps the wooden clapper arm shut with an elastic double-bounce recoil.
4. **Bottom-Right: Broadcast Studio Camera Rig (`CameraRigProp.tsx`)**
   - *Visual Form:* Heavy studio pedestal broadcast camera with teleprompter hood and tally lamp.
   - *Interaction:* Clicking smoothly pans the camera head 15° toward the battlefield and pulses its top red tally light.

### 10.2 Media Equipment Rental Centre Props
5. **Top-Left: Front Desk Service Call Bell (`ServiceBellProp.tsx`)**
   - *Visual Form:* Polished brass mechanical counter bell on a dark mahogany base beside a brass receipt spindle.
   - *Interaction:* Clicking depresses the central plunger with a high-frequency vibration ripple and a puff of dust.
6. **Top-Right: Barcode Scanner & Return Chute (`BarcodeScannerProp.tsx`)**
   - *Visual Form:* Handheld industrial laser scanner docked in a metal cradle over a stainless steel return chute.
   - *Interaction:* Clicking projects a vivid red laser scan line sweep across the chute bed with illuminated sensor blinks.
7. **Top-Left / Bottom-Left: Coiled Cable Reel Stand (`CableReelProp.tsx`)**
   - *Visual Form:* Heavy steel reel rack wound with thick black BNC video and XLR audio cables.
   - *Interaction:* Clicking spins the cable drum rapidly with inertia decay and an elastic cable-whip bounce.
8. **Bottom-Right: Booking Queue Ticket Dispenser (`TicketDispenserProp.tsx`)**
   - *Visual Form:* Red metal "Take a Number" ticket dispenser with a numbered paper slip protruding.
   - *Interaction:* Clicking advances the mechanical wheel, dispenses a fresh paper slip, and ejects a paper stub.

### 10.3 Christmas-Themed Fantasy Battlefield Props
9. **Top-Left: Miniature Desktop Snowglobe (`SnowglobeProp.tsx`)**
   - *Visual Form:* Glass spherical dome with a brass base encasing a miniature diorama of the Booking Centre desk.
   - *Interaction:* Clicking shakes the globe with a violent spring wobble, swirling a dense vortex of sparkling gold/silver glitter snow particles that settle over 5 seconds.
10. **Top-Right: Fairy Light Garland Controller (`FairyLightsProp.tsx`)**
    - *Visual Form:* Pine needle garland draped with micro LED fairy light strings connected to a rotary dial.
    - *Interaction:* Clicking steps the rotary dial, cycling light patterns: Chase $\rightarrow$ Shimmer $\rightarrow$ Warm Steady $\rightarrow$ Multicolor Twinkle.
11. **Bottom-Left: Toy Nutcracker Guard (`NutcrackerProp.tsx`)**
    - *Visual Form:* Traditional wooden nutcracker figurine painted in Humber technician blue and gold uniform.
    - *Interaction:* Clicking snaps the wooden jaw down and snaps the wooden arm into a crisp salute.
12. **Bottom-Right: Stacked Holiday Gift Box (`GiftBoxProp.tsx`)**
    - *Visual Form:* Tower of three wrapped presents in metallic foil with a large satin ribbon bow.
    - *Interaction:* Clicking twitches the ribbon bow with an elastic wobble and releases a fountain of floating golden star sparkle particles.

---

## 11. COMBAT & ANIMATION DESIGN

All combat animations follow the **Tactile Physical CCG VFX** paradigm: fast, punchy, and readable (~250–500ms):

### 11.1 Lifecycle Animation Sequence
1. **Deployment (~350ms):**
   - Card leaves hand, resolves into 3D minion pedestal above target bay.
   - Slams down with vertical deceleration, settling with a subtle dust ring and brass resonance vibration.
2. **Attack Clash (~450ms total):**
   - *Wind-up (100ms):* Attacker leans back slightly and compresses.
   - *Strike (150ms):* Attacker surges forward across the divider line, slamming directly into defender's pedestal face.
   - *Impact Contact (50ms):* Contact triggers camera trauma micro-shake (3–5px), radial impact shockwave, and floating damage numbers (`-X HP`).
   - *Retaliation & Return (150ms):* Counter-damage pops up; attacker slides smoothly back to home bay.
3. **Defeat / Clock Out (~400ms):**
   - When HP reaches 0, minion pedestal cracks into 6 stone fracture chunks that collapse into the bay and dissolve with a grey smoke puff.
4. **Incident (Webco Spells):**
   - A floating holographic booking terminal window opens over the arena center.
   - Spell energy arcs outward from the terminal, striking designated target bays with luminous geometric beams.
5. **Shift Crystal Replenishment:**
   - At turn start, empty crystal sockets ignite sequentially with vibrant cyan energy and an expanding ring wave.

---

## 12. ASSET CREATION & SOURCING STRATEGY

To guarantee zero dependency on external image generators or missing files:
1. **Procedural & Primitive 3D Geometry:**
   - Plinth, bays, pedestals, frames, room walls, ceiling trusses, and props are constructed using Three.js built-in primitives (`BoxGeometry`, `CylinderGeometry`, `ExtrudeGeometry`, `TorusGeometry`) combined into compound meshes.
   - Zero external 3D model loaders (`.gltf`/`.glb`) required for core gameplay.
2. **PBR Procedural Shaders & Canvas Textures:**
   - Sandstone, brushed brass, velvet felt, soundproof foam, and hazard stripes are generated procedurally via HTML5 2D Canvas texture generators and Three.js `CanvasTexture` utilities.
   - Guarantees instant asset availability, zero network requests, and zero broken links.
3. **Official Card Scan Integration:**
   - Minion and equipment pedestals use the existing, verified card image registry (`resolveCardArtwork` / `CARD_LIBRARY`).

---

## 13. PERFORMANCE & BROWSER COMPATIBILITY STRATEGY

### 13.1 Performance Budget
- **Target Frame Rate:** Solid **60 FPS** on standard Mac browsers (Safari, Chrome, Firefox).
- **Draw Call Budget:** $\le 85$ draw calls per frame (achieved via geometry merging and shared PBR materials).
- **Triangle Budget:** $\le 75,000$ triangles total for complete scene including room diorama and props.

### 13.2 Tiered Quality System (`QUALITY_PRESETS`)
```typescript
interface QualitySettings {
  shadows: boolean;
  shadowMapSize: number;
  pixelRatioCap: number;
  fxParticles: boolean;
  postProcessing: boolean;
}
```
- **High Tier (Default on Desktop):** `shadows: true`, `shadowMapSize: 2048`, `pixelRatioCap: 2.0`, `fxParticles: true`.
- **Medium Tier (Laptops / Integrated GPU):** `shadows: true`, `shadowMapSize: 1024`, `pixelRatioCap: 1.5`, `fxParticles: true`.
- **Low Tier (Auto-triggered if rAF pacing drops below 40 FPS):** `shadows: false`, `pixelRatioCap: 1.0`, `fxParticles: false`.

### 13.3 Permanent Hardware Failover
- If WebGL crashes or context is lost, the verified `Battlefield3DErrorBoundary` immediately and seamlessly falls back to the classic 2D digital board with zero state loss.

---

## 14. DEVELOPER DIAGNOSTICS SEPARATION

In accordance with the Director's mandate, all developer controls are completely removed from the normal player interface:
1. **Player Interface:** Clean CCG interface. Zero debug buttons, zero frame dumps, zero simulation switches.
2. **Access Methods for Developers and Automated QA:**
   - **URL Query Parameter:** Loading the app with `?debug3d=1` mounts a collapsible, semi-transparent developer drawer in the top-right corner.
   - **Hotkey Toggle:** Pressing the backtick key (`` ` `` / `~`) toggles the developer drawer open and closed.
3. **Testing Automation:** Global window hooks (`window.__BW_3D_PERF__`, `window.__BW_SIMULATE_CONTEXT_LOSS__`, `window.__BW_RESTORE_CONTEXT__`) remain registered and fully accessible to Playwright and automated test scripts without cluttering the visible UI.

---

## 15. GAMEPLAY ISOLATION & REGRESSION SAFEGUARDS

The 3D battlefield remains strictly a **unidirectional presentation layer**:
- **Zero Gameplay Computation:** The 3D scene performs zero attack calculations, zero health clamping, zero queue ticket timers, and zero turn management.
- **Engine Authority:** All state flows down through `VisualGameState` via `useBattlefield3DState`.
- **Action Serialization:** All interactions route up through `actionBridge3D.ts` to `onAction(action)`.
- **Canonical Terminology:** Exclusively enforces Stage T terminology: **Attack**, **Health**, and **Player Health**. Legacy tokens (`efficiency`, `stamina`, `morale`) remain internal mapping details.
- **Dynamic Bay Capacity:** Fully enforces Stage A independent capacity (5 to 10 bays per side).

---

## 16. PROPOSED COMPONENT & FILE ARCHITECTURE

The Gate 4B presentation upgrade will be authored within the isolated `src/ui/components/battlefield3d/` module:

```
src/ui/components/battlefield3d/
├── Battlefield3DCanvas.tsx              # Main R3F Canvas and lighting pipeline
├── Battlefield3DErrorBoundary.tsx       # WebGL context-loss trapping & 2D fallback
├── CameraRig.tsx                        # 58° high-angle dynamic camera rig
├── TabletopPlinth.tsx                   # Central sandstone & brass diorama chassis
├── MinionPedestal.tsx                   # 3D illustrated card minion with stat badges
├── EquipmentBadge.tsx                   # Lateral brass equipment attachment socket
├── TacticalBaySocket.tsx                # Recessed bay tray & dynamic 5-10 slider
├── HeroCommandPedestal.tsx              # 3D Dave/Maya hero podiums with health dials
├── HandFan3D.tsx                        # Docked 3D perspective card fan
├── CombatVFXOverlay.tsx                 # Combat slide, impact, and fracture effects
├── DevDiagnosticsDrawer.tsx             # Collapsible developer tools (?debug3d=1 / `)
├── environments/
│   ├── EnvironmentDiorama.tsx           # Environment switcher & lighting rig
│   ├── SoundstageEnvironment.tsx        # Film studio walls, trusses, and lighting
│   ├── RentalCentreEnvironment.tsx      # Humber Booking Centre cages and shelving
│   └── HolidayCentreEnvironment.tsx     # Christmas garland, snow, and fireplace
├── props/
│   ├── CornerProp.tsx                   # Base interactive corner prop wrapper
│   ├── SoundstageProps.tsx              # Spotlights, On-Air sign, clapperboard, camera
│   ├── RentalProps.tsx                  # Desk bell, scanner, cable reel, ticket dispenser
│   └── HolidayProps.tsx                 # Snowglobe, fairy lights, nutcracker, gift box
├── adapters/
│   ├── useBattlefield3DState.ts         # Pure read-only state adapter hook
│   └── actionBridge3D.ts                # Action serialization and dispatch bridge
├── utils/
│   ├── proceduralTextures.ts            # PBR canvas textures (stone, brass, felt, wood)
│   └── qualityManager.ts                # Adaptive FPS & quality preset scaler
└── tests/
    ├── gate4b_scale_camera.test.ts      # Camera math & 58° lock tests
    ├── gate4b_minion_pedestal.test.ts   # Stat badge & equipment tests
    ├── gate4b_environments.test.ts      # Theme switching & prop tests
    └── gate4b_combat_vfx.test.ts        # Action bridge & animation tests
```

---

## 17. TESTING & ACCEPTANCE CRITERIA

Every stage must satisfy rigorous physical verification gates:
1. **Automated Unit Verification:** 100% pass rate across all existing 1,048 tests plus new Gate 4B test suites. Zero regressions.
2. **TypeScript Compilation:** `npx tsc --noEmit` exits with 0 errors.
3. **Production Bundle Build:** `npm run build` succeeds with zero errors.
4. **Frame Pacing Benchmark:** Statistical rAF pacing telemetry captures $\ge 55$ FPS average on standard Mac browsers with $\le 2\%$ slow frames.
5. **Browser Verification:** Authentic browser subagent verification executing live card play, minion combat clash, turn advance, and corner prop interactions.
6. **Physical Backups:** Pre-work and post-work timestamped physical backups in `/tmp/` for every implementation stage.

---

## 18. STAGED IMPLEMENTATION SEQUENCE (GATE 4B-1 THROUGH GATE 4B-6)

Implementation is strictly divided into six sequential, testable stages:

```mermaid
flowchart LR
    B1["4B-1: Scale & Camera"] --> B2["4B-2: Minions & Bays"]
    B2 --> B3["4B-3: 3D Hand & Cards"]
    B3 --> B4["4B-4: Environments"]
    B4 --> B5["4B-5: Props & Combat VFX"]
    B5 --> B6["4B-6: Polish & Acceptance"]
```

### Stage 4B-1: Battlefield Scale, Camera, Layout & Full Viewport Composition
- **Scope:**
  - Remove `max-w-5xl` CSS restriction; expand 3D Canvas to full-bleed viewport.
  - Implement close-in camera coordinates: `(0, 7.5, 4.686)` locked at 58°.
  - Scale tabletop plinth to fill 72–76% of vertical screen height.
  - Relocate developer controls into `DevDiagnosticsDrawer.tsx` (URL/hotkey only).
  - Embed `HeroCommandPedestal.tsx` into north and south plinth rims.
- **Verification:** Unit tests for camera geometry and layout bounds; browser screenshot verifying dramatic close-in fill.

### Stage 4B-2: Character, Equipment & Battlefield Bay Representations
- **Scope:**
  - Implement `MinionPedestal.tsx`: 3D illustrated card medallions with department frames and Attack/Health badges.
  - Implement `EquipmentBadge.tsx`: Lateral brass attachment sockets on minion flanks.
  - Implement `TacticalBaySocket.tsx`: Recessed brass trays and dynamic 5-to-10 bay sliding animation.
- **Verification:** Unit tests verifying minion stat mapping and equipment slot isolation; browser test verifying deployed cards on the 3D board.

### Stage 4B-3: Card & Hand 3D Presentation & Interaction
- **Scope:**
  - Implement `HandFan3D.tsx`: Docked perspective card fan resting at bottom screen edge.
  - Add hover lift, dynamic drop shadows, and drag-and-drop raycasting onto battlefield bays.
  - Connect card play gestures directly to `actionBridge3D.onPlayCard`.
- **Verification:** Playwright/browser test dragging a card from hand to an empty bay and confirming successful deployment in match state.

### Stage 4B-4: Environment Construction & Three Themed Environments
- **Scope:**
  - Implement `EnvironmentDiorama.tsx`, `SoundstageEnvironment.tsx`, `RentalCentreEnvironment.tsx`, and `HolidayCentreEnvironment.tsx`.
  - Add room walls, ceiling truss grids, perimeter clutter, and theme-specific lighting.
  - Integrate theme selection with `state.battlefieldTheme`.
- **Verification:** Visual verification of all three environments rendering seamlessly behind the plinth.

### Stage 4B-5: Corner Props, Combat VFX & Animation Polish
- **Scope:**
  - Implement all 12 pure visual easter egg corner props (4 per theme) with 1-click micro-reactions.
  - Implement `CombatVFXOverlay.tsx`: Physical attack slides, impact contact shockwaves, camera trauma micro-shake, damage numbers, and minion fracture defeat.
- **Verification:** Click-test all 12 props; verify combat animations execute smoothly without state desync.

### Stage 4B-6: Performance, Responsive Layout, Accessibility & Final Acceptance
- **Scope:**
  - Implement `qualityManager.ts` and tiered quality scaling.
  - Verify responsive bounds down to 1024 × 768 and up to ultrawide 21:9.
  - Capture statistical frame pacing telemetry ($\ge 55$ FPS).
  - Verify complete WebGL context-loss recovery and 2D fallback.
- **Verification:** Comprehensive verification gate: 100% test pass rate, 0 type errors, clean production build, and final visual audit report.

---

## 19. RISKS, DEPENDENCIES & UNRESOLVED DECISIONS

| Risk Factor | Impact | Mitigation Strategy |
| :--- | :---: | :--- |
| **WebGL Context Loss** | High | Trapped at canvas and error boundary with `e.preventDefault()`, auto-falling back to 2D classic board with `MAX_RETRIES = 3`. |
| **GPU Overload on Low-End Laptops** | Medium | `qualityManager.ts` dynamically drops shadow map resolution and disables particle emitters if frame rates drop below 40 FPS. |
| **Small Window / Aspect Ratio Clipping** | Medium | Camera rig dynamically scales $k_{aspect} = \max(1.0, 1.60 / A)$ and clamps plinth dimensions to guarantee zero clipping down to 1024 × 768. |
| **DOM / Three.js Event Desynchronization** | Medium | Pointer events use Three.js raycasting on dedicated invisible collision planes with pointer capture. |
| **Asset Loading Latency** | Low | Core geometry and materials are 100% procedural; card scans utilize local browser-cached images. |

---

## 20. EXACT SCOPE BOUNDARIES FOR EACH IMPLEMENTATION STAGE

```
+---------------------------------------------------------------------------------------+
| STAGE       | INCLUDED IN SCOPE                      | STRICTLY EXCLUDED              |
|-------------+----------------------------------------+--------------------------------|
| Gate 4B-1   | Full-bleed canvas, camera rig at 58°,  | Character 3D meshes, hand 3D,  |
|             | plinth resize to 74% fill, dev drawer, | corner props, combat VFX,      |
|             | hero command pedestals.                | environment dressing.          |
|-------------+----------------------------------------+--------------------------------|
| Gate 4B-2   | Minion pedestals, stat badges,         | Hand 3D cards, corner props,   |
|             | equipment lateral sockets, bay trays,  | room environments,             |
|             | dynamic 5-10 bay sliders.              | combat impact VFX.             |
|-------------+----------------------------------------+--------------------------------|
| Gate 4B-3   | 3D hand fan, card hover/lift physics,  | Room environments,             |
|             | drag-to-bay raycasting.                | corner props, combat VFX.      |
|-------------+----------------------------------------+--------------------------------|
| Gate 4B-4   | Soundstage, Rental Centre, and         | Corner props, combat VFX.      |
|             | Holiday Centre room environments.      |                                |
|-------------+----------------------------------------+--------------------------------|
| Gate 4B-5   | 12 pure visual easter egg props,       | Quality scaling, responsive    |
|             | attack clash slide, impact trauma.     | clamping refactors.            |
|-------------+----------------------------------------+--------------------------------|
| Gate 4B-6   | Quality presets, responsive testing,   | Core feature additions,        |
|             | accessibility check, final acceptance. | geometry redesigns.            |
+---------------------------------------------------------------------------------------+
```

---

## STOPPING CONDITION
**GATE 4B PLANNING PHASE IS COMPLETE.**  
No source code, dependencies, game mechanics, or visual presentations have been modified.  
Awaiting formal Director review and explicit authorization prior to initiating **Gate 4B-1 Implementation**.
