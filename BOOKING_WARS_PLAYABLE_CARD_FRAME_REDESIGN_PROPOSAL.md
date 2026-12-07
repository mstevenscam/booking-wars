# BOOKING WARS — PLAYABLE CARD FRAME REDESIGN
## Visual Design Investigation, Creative Direction & Architecture Proposal (Read-Only — Do Not Implement)

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Role:** Visual Design Lead & Creative Director  
**Mode:** Strictly Read-Only Investigation & Design Proposal (`Implementation Authorization: NOT GRANTED`)  
**Date:** November 24, 2026  
**Governing Directives:** [AGENTS.md](./AGENTS.md), [MULTI_AGENT_ENGINEERING_PROTOCOL.md](./MULTI_AGENT_ENGINEERING_PROTOCOL.md)  
**Interactive Concept Studio Artifact:** [BOOKING_WARS_CARD_FRAME_CONCEPTS_MOCKUP.html](file:///Users/stevensm/.gemini/antigravity/brain/6f55edd1-52ed-41f6-ba15-7a6136212752/BOOKING_WARS_CARD_FRAME_CONCEPTS_MOCKUP.html)

> [!IMPORTANT]
> **STRICT READ-ONLY DESIGN PROPOSAL:**  
> Zero application source files, stylesheets, tests, card definitions, artwork assets, IndexedDB stores, `localStorage` entries, or saved decks have been modified. No implementation may begin until the Director reviews and approves a visual direction.

---

## 1. SUMMARY OF THE CURRENT VISUAL PRESENTATION & ARCHITECTURE AUDIT

Before proposing new proportions or frame geometry, we audited every component, stylesheet, and canvas generator that renders playable cards across the application.

### 1.1 Existing Card Rendering Contexts & Component Ownership
A critical architectural finding is that **a single component does not render every card in every game context**. Playable cards are currently rendered by **three distinct rendering pipelines**:

| Game Context | Component / Module | Size Mode / Dimensions | Aspect Ratio | How It Renders Today |
| :--- | :--- | :--- | :---: | :--- |
| **1. Player Hand (`HandFan`)** | [CardView.tsx](./src/ui/components/CardView.tsx#L195-L203) inside [HandFan.tsx](./src/ui/components/HandFan.tsx#L164-L171) | `size="compact"`<br>`w-28` (`112px`) / `sm:w-32` (`128px`)<br>`h-40` (`160px`) / `sm:h-46` (`184px`) | `1 : 1.43` (`0.70`) | Radial fan (`±3.8°–4.8°/card`), overlap `68px–98px`. Top-left Shift crystal and header remain visible; bottom corners partially overlap adjacent cards until hovered/selected. |
| **2. Deck Builder Catalog Grid** | [CardView.tsx](./src/ui/components/CardView.tsx#L196) inside [DeckBuilderScreen.tsx](./src/ui/screens/DeckBuilderScreen.tsx#L720-L725) | `size="compact"`<br>`112×160px` / `sm: 128×184px` | `1 : 1.43` (`0.70`) | Dense 2–5 column grid. Overlays external `Physical` badge at `top-1 left-1` (colliding with the top-left Shift crystal) and `1 / 2` quantity badge at `top-1 right-1` (colliding with the `(i)` Inspect button). |
| **3. Card Collection & Archive Variations** | [CardView.tsx](./src/ui/components/CardView.tsx#L198) inside [CardCollectionScreen.tsx](./src/ui/screens/CardCollectionScreen.tsx#L502-L507), [CardArchiveScreen.tsx](./src/ui/screens/CardArchiveScreen.tsx#L831-L835), [CreatePlayableCardModal.tsx](./src/ui/archive/CreatePlayableCardModal.tsx#L547) | `size="standard"`<br>`w-42` (`168px`) / `sm:w-48` (`192px`)<br>`h-60` (`240px`) / `sm:h-68` (`272px`) | `1 : 1.42` (`0.705`) | Binder grid showcase (`2–5` columns). Full header, `40%` artwork window, crossbar diamond, `3`-line text clamp, keyword pills, 1-line flavor text, and bottom stat circles. |
| **4. Enlarged Card Inspector Modal** | [CardView.tsx](./src/ui/components/CardView.tsx#L199) inside [CardInspectorModal.tsx](./src/ui/components/CardInspectorModal.tsx#L89) | `size="large"`<br>`w-68` (`272px`) / `sm:w-76` (`304px`)<br>`h-96` (`384px`) / `sm:h-[430px]` | `1 : 1.41` (`0.707`) | Left studio pane of the modal (`isInteractable={false}`). Uses the exact same `28×28px` Shift gem, `14×14px` rarity diamond, and `28×28px` stat circles as `standard`, making those medallions look undersized on a `304×430px` chassis. |
| **5. 2D Battlefield Deployed Minion** | [BoardMinionTile.tsx](./src/ui/components/BoardMinionTile.tsx#L46-L347) *(Separate component — does NOT use `CardView`)* | `w-20` (`80px`) → `lg:w-30` (`120px`)<br>`h-26` (`104px`) → `lg:h-38` (`152px`) | `1 : 1.27` (`0.789`) | Sculpted rounded-oval board token (`rounded-[2rem]`, `62%` portrait height, compact name/department ribbon, protruding corner Attack/Health circles, `GUARD` outer shield, `+X BUF` cyan halo, `ZZZ` sleep pill, `⚡x1` equipment badge, and hover tactical tooltip). |
| **6. 3D Arena Pedestal Token** | [MinionPedestal.tsx](./src/ui/components/battlefield3d/MinionPedestal.tsx) + [cardTextureGenerator.ts](./src/ui/components/battlefield3d/utils/cardTextureGenerator.ts#L95-L356) | 3D Box (`1.36 × 0.2 × 1.94`) + `512 × 768` (`2:3`) 2D CanvasTexture | `1 : 1.43` (`0.69` mesh / `0.667` texture) | Procedurally drawn 2D `<canvas>` mapped onto a Three.js plane with lowered physical 3D stat cylinders (`y=0.18`) and lateral circular `256×256` equipment badges. *(Note: `getDepartmentColors` in `cardTextureGenerator.ts:74-88` currently maps department colors differently from `CardView.tsx:97-106`.)* |

### 1.2 Diagnosis of Current Visual Limitations in `CardView.tsx` & `index.css`
While `CardView.tsx` and `src/index.css` (`lines 1150–1736`) establish a functional dark-slate card container with category borders, the current presentation still reads like a **styled UI Flexbox card** rather than a **cast-metal and carved-stone physical collectible**:

1. **Single-Border Box Geometry:** `.ccg-card-chassis` is a `border-radius: 1.4rem` `<div>` with a `3.5px solid` CSS border (`#d4af37`, `#94a3b8`, `#f43f5e`, `#eab308`). It lacks an outer cast-metal rim, inner recessed bevel channel, corner bolsters, or physical silhouette breakouts.
2. **Flat Header Bar vs. Integrated Nameplate:** The card title (`lines 270–288`) sits in a plain semi-transparent gradient (`bg-gradient-to-b from-black/90`) rather than an embossed physical nameplate or suspended scroll banner.
3. **Rectangular Full-Bleed Artwork Window:** `.ccg-artwork-window` (`lines 291, 1727–1736`) spans `100%` of the card width (`w-full`) with only a `2px` top/bottom black border, touching the outer CSS border directly instead of sitting inside a deep, chamfered metal bezel.
4. **Conflated Rarity, Classification & Special Designation (`CardView.tsx:145-193` & `cardAccessors.ts:21-53`):**
   - Currently, `normalizeCardRarity()` maps `'RARE'` and `'UNIQUE'` to `'UNIQUE'`, and includes `'SUPERVISOR'` in the rarity enum.
   - `CardView.tsx:169-192` uses a single `isSupervisor ? ... : isUnique ? ... : normalizedRarity === 'UNCOMMON' ? ... : ...` chain to style BOTH the outer border (`rarityBezelClass`) AND the center crossbar diamond (`ccg-rarity-diamond`).
   - As a result, **`UNIQUE` is currently rendered as a blue `rarity-gem-rare` diamond jewel** (violating Section 5: *"Do not make the UNIQUE badge look like a rarity gem or rarity frame"*), **`SUPERVISOR` is treated as a rarity tier** (violating Section 5: *"SUPERVISOR is a classification, not a rarity"*), and **`getCardTypeDisplayName('CHARACTER')` labels every Character—including Supervisors and Faculty—as `"Work Study"`** (violating Section 5: *"WORK STUDY and FACULTY are classifications, not card types"*).
5. **Generic Circular Stat Badges:** `.ccg-stat-attack` and `.ccg-stat-stamina` (`index.css:1633-1687`) are plain `28×28px` `border-radius: 9999px` circles trapped inside a `bg-slate-950` footer strip (`h-6 sm:h-7`), rather than dimensional, silhouette-breaking physical medallions (e.g., an AV gear-cog/XLR strike emblem for Attack and a reinforced equipment flight-case shield for Health).
6. **Dark Rules Text Box Lacks Collectible Texture:** `.card-text-shield` (`index.css:1357-1360`) is a near-black (`rgba(8,12,19,0.96)`) box that blends into the dark card body instead of providing a recessed, high-contrast archival work-order plaque or equipment spec plate.

### 1.3 Artwork Preservation & Non-Destructive Framing Audit
- Playable cards load original physical scans (`blob:...` from IndexedDB `archive_binaries` or `derived_thumbnails`) or official illustrations (`/assets/cards/art/*.jpg`), falling back to `CardArtFallback.tsx`.
- Every `<img>` applies `style={getArtworkTransformStyle(card.artworkPositioning)}` (`panX`, `panY`, `zoom` configured by the user in `ArtworkPositionEditorModal.tsx`).
- **Design Invariant:** The redesigned artwork aperture must preserve the exact `aspect-ratio` (`~4:3` / `1.33–1.38`) and CSS `overflow: hidden` + `getArtworkTransformStyle()` pipeline so **100% of existing source scans and user pan/zoom adjustments render identically without cropping or altering a single pixel of source artwork**.

---

## 2. THREE ORIGINAL CARD-FRAME CONCEPTS

To explore the full spectrum of *"Fantasy meets Humber College Booking Centre"* at Hearthstone collectible quality, we developed three distinct original visual concepts. You can inspect and compare all three live in the interactive concept studio artifact ([BOOKING_WARS_CARD_FRAME_CONCEPTS_MOCKUP.html](file:///Users/stevensm/.gemini/antigravity/brain/6f55edd1-52ed-41f6-ba15-7a6136212752/BOOKING_WARS_CARD_FRAME_CONCEPTS_MOCKUP.html)).

### Concept A — Grand Fantasy (*"The Arcane Guild of Studio G-104"*)
- **Core Fantasy Premise:** Reimagines the Humber Media Studies Equipment Cage as an ancient wizardry guild where C-stands are forged like dwarven halberds, patch cables conduct arcane aether, and booking forms are royal decrees.
- **Layered Frame Construction:**
  - **Outer Frame:** Deep burnished bronze and antique 24k gold filigree with sweeping acanthus leaf scrollwork along the upper shoulders and lower flanks.
  - **Inner Trim:** Hammered dark iron channel lined with glowing arcane-blue runes (`#38bdf8`).
  - **Artwork Window:** Sculpted gothic arch aperture with cast-bronze corner gargoyles clutching tiny microphones and boom poles.
  - **Nameplate:** Curved, dimensional floating parchment banner with folded ribbon tails suspended across the base of the artwork arch.
  - **Lower Text Panel:** Warm aged vellum scroll inset (`#f5ebd6` / dark sepia ink) pinned by four ornate brass rosettes.
  - **Stat Medallions:** Spiked golden sun-crest for Attack; faceted crimson-and-brass heraldic kite shield for Health.
- **Strengths:** Immediately evokes classic high-fantasy CCGs with dramatic depth and opulent gold/bronze reflections.
- **Trade-offs:** Heavy scrollwork leans closer to traditional medieval fantasy than the distinctly comedic Humber College AV/production-studio identity, and intricate filigree curls risk softening at `112×160px` (`compact`) scale.

### Concept B — Industrial Fantasy (*"The Mythic Soundstage & Gear Cage Foundry"* — RECOMMENDED)
- **Core Fantasy Premise:** Fuses ornate tabletop-fantasy metalwork with authentic Booking Centre equipment-room hardware. Cards look like **masterwork physical artifacts forged in a fantasy film-studio foundry**—combining heavy brushed gunmetal, cast warm brass, Pelican flight-case corner latches, engraved optical-lens aperture rings, BNC bayonet collars, and glowing blue studio tally-light conduits.
- **Layered Frame Construction:**
  - **Layer 1 (Outer Cast Chassis):** Heavy dark forged iron (`#141821`) with chamfered outer edges, deep drop-shadow elevation, and four **cast-brass flight-case corner bolsters** secured by hexagonal machined rivets.
  - **Layer 2 (Department Anodized Channel & Conduit):** Recessed brushed-steel channel (`3px` deep) carrying a subtle glowing studio-blue (`#0ea5e9`) or department-tinted fiber-optic trace line connecting the Shift gem to the lower medallions.
  - **Layer 3 (Recessed Artwork Bezel):** Inset frame with a brushed-brass inner lip (`2px` specular top edge, `3px` cast inner shadow) and subtle camera-viewfinder corner ticks or family-specific bezel geometry that frames the original scan like a prized collector plate.
  - **Layer 4 (Integrated Dimensional Nameplate):** Riveted cast-metal ribbon plate straddling the artwork base and text box—slightly arched for Characters, bolted chassis tag for Equipment, hazard-clamped dispatch bar for Incidents, and wax-sealed brass ledger bar for Policies.
  - **Layer 5 (Recessed Work-Order / Spec Plaque):** High-contrast warm dark-parchment or anodized obsidian rules box with crisp engraved inner borders, separating the ability header, rules text, keyword chips, and satirical lore.
  - **Layer 6 (Silhouette-Breaking Corner Medallions):**
    - **Shift Cost (Top-Left):** Faceted hexagonal **Studio Quartz Lens Gem** set inside a notched brass lens-iris collar that protrudes `4px` outside the top-left corner.
    - **Attack (Bottom-Left):** Dimensional **Brass Gear-Blade & Crossed XLR Strike Medallion** with warm tungsten-amber core.
    - **Health (Bottom-Right):** Heavy **Reinforced Flight-Case Shield Medallion** in deep emerald/ruby enamel (switching to an electrified cyan double-bezel when `+X BUF` ablative buffer is active).
- **Strengths:** 100% original **BOOKING WARS** visual identity. It delivers Hearthstone's tactile toy-like weight, layered metal depth, and readable silhouette while celebrating the comedic campus AV lore (C-stands, Soundcraft mixers, barcode scanners, gaffer tape, and overdue red notices).

### Concept C — Premium Collectible (*"The Archival Limited-Edition Slab"*)
- **Core Fantasy Premise:** A sleek, museum-grade collectible trading card presentation inspired by high-end metal-framed collector slabs and precision broadcast consoles.
- **Layered Frame Construction:**
  - **Outer Frame:** Clean double-chamfered brushed titanium and satin brass bezel with micro-engraved hairline rules and subtle corner pins.
  - **Artwork Window:** Expansive gallery-style recessed matte aperture (`44%` card height) with crisp `45°` mitered metallic corners.
  - **Nameplate & Type Bar:** Streamlined horizontal split-bar with precision typography and right-aligned classification pill.
  - **Lower Text Panel:** Ultra-clean dark slate plaque maximizing typography legibility and breathing room.
  - **Stat Medallions:** Geometric octagon badges integrated neatly into the lower frame corners.
- **Strengths:** Exceptional small-size legibility and clean modern hierarchy.
- **Trade-offs:** More restrained and formal; sacrifices some of the exaggerated, playful tabletop-fantasy charm and physical chunkiness requested in Section 1.

---

## 3. RECOMMENDED VISUAL DIRECTION

### Recommendation: **Concept B — Industrial Fantasy (*"The Mythic Soundstage & Gear Cage Foundry"*), incorporating Concept C's LOD (Level-of-Detail) typography discipline at compact gameplay scales.**

#### Why Concept B Best Serves BOOKING WARS:
1. **Unmistakable Original Identity ("Fantasy meets Humber College"):** Unlike generic medieval scrollwork (Concept A) or a clean modern TCG border (Concept C), Concept B turns the physical reality of the Humber Booking Centre—Pelican road cases, brass patch-bay jacks, cinema lens rings, C-stand knuckles, and stamped work-order plaques—into heroic fantasy craftsmanship.
2. **Hearthstone-Level Dimensionality Without Derivative Copying:** Hearthstone cards succeed because every element has a distinct **material role** (cast metal frame, recessed portrait well, dimensional banner, protruding jewel/medallions, and high-contrast text well). Concept B achieves that exact 6-layer physical depth using original studio-foundry hardware motifs.
3. **Harmonizes With the Existing Tabletop & 3D Arena Aesthetic:** The game's 2D battlefield mat and 3D arenas (`Film Studio Soundstage`, `Media Equipment Rental Centre`, `Christmas Fantasy`) already use sandstone, warm brass rails (`divider-brass-rail`), conveyor rollers (`QueueConveyor.tsx`), and studio spotlights. Concept B cards look like they were physically forged for that tabletop.
4. **Natural Structural Differentiation Across the 4 Card Families:** Industrial Fantasy provides authentic hardware metaphors for `CHARACTER` (ID badge / guild crest arch), `EQUIPMENT` (machined titanium attachment rig with mounting lugs), `INCIDENT` (high-voltage Webco hazard housing with caution clamps), and `POLICY` (gilded institutional clipboard decree with official stamp).

---

## 4. DETAILED CARD ANATOMY & INFORMATION HIERARCHY

The proposed anatomy preserves the existing outer aspect ratio (`~1 : 1.42`, so existing grid layouts in `CardCollectionScreen`, `DeckBuilderScreen`, `HandFan`, and `CardInspectorModal` require zero container-grid breaks) while reorganizing the internal layers for maximum artwork prominence and zero badge collisions.

### The 11 Anatomical Elements & Proportional Budget (`Standard: 192×272px` / `Large: 304×430px`)

| # | Anatomical Element | Vertical Budget | Visual & Structural Specification |
| :-: | :--- | :---: | :--- |
| **1** | **Outer Ornamental Frame** | `100%` outer (`6px` wall thickness) | Cast dark iron / gunmetal chassis (`border-radius: 18px`) with 4 raised corner bolsters (brass flight-case corners on Character/Policy, machined steel on Equipment, hazard-clamped bronze on Incident) and 8 micro-rivets. |
| **2** | **Inner Raised Trim (Rarity Rail)** | Inset `5px` from outer edge (`2px` rail) | Continuous metallic trim strip surrounding the artwork and text well. Its material finish encodes canonical **Rarity** (`COMMON` brushed pewter, `UNCOMMON` oxidized emerald-bronze, `RARE` illuminated cobalt-sapphire & silver) without hijacking classification or `UNIQUE`. |
| **3** | **Card Nameplate** | `11%` (`~30px` std / `46px` lg) | **Central Sculpted Crossbar Nameplate** directly below the artwork window. Moving the nameplate to the center waist frees the top of the card so the artwork window rises higher, prevents the top-left Shift gem from crowding long card titles (like *"Emergency Coffee Stash (Red Bull Reserve)"*), and eliminates the Deck Builder `Physical` / `1/2` top-corner badge collision! |
| **4** | **Cost / Shift Indicator** | Top-Left Corner (`34×34px` std, `48×48px` lg, `26×26px` compact) | Faceted hexagonal **Studio Quartz Gem** (`#06b6d4` → `#0284c7` with `#cffafe` top-left specular facet) seated inside a cast-brass lens-iris bezel (`4px` overhang outside the card frame silhouette). Displays bold tabular-numeral Shift cost (`15px` std, `22px` lg, `12.5px` compact) with a `2px` obsidian stroke. |
| **5** | **Original Artwork Window** | `43%` (`~116px` std / `186px` lg / `68px` compact) | Recessed `6px` inside the side rails (no longer full-bleed edge-to-edge). Framed by a `2.5px` beveled metallic aperture ring with `inset 0 6px 14px rgba(0,0,0,0.85)` depth shadow. Preserves `100%` of `resolveCardArtwork()` and `getArtworkTransformStyle(card.artworkPositioning)`. |
| **6** | **Card Type Indicator** | Sub-Nameplate Left Pill (`6%` bar) | Explicitly displays the canonical **Card Type** (`CHARACTER`, `EQUIPMENT`, `INCIDENT`, `POLICY`)—never conflating `CHARACTER` with `"Work Study"`. |
| **7** | **Classification & Department Indicator** | Sub-Nameplate Right Pill (`6%` bar) | For `CHARACTER` cards, explicitly displays the canonical **Classification** (`SUPERVISOR`, `WORK STUDY`, or `FACULTY`) alongside the Department crest/color (`Student`/`TECH`, `Tech`/`ADMIN`, `Anti Workstudy`/`FACILITIES`, `CHAOS`/`BOOKING`, `1/1`/`CHAOS`). For non-Characters, displays the Department and subtype tag (`Gear Attachment`, `Webco Spell`, `Admin Directive`). |
| **8** | **Ability & Description Panel** | `32%` (`~86px` std / `138px` lg) | Recessed archival plaque with a subtle warm tungsten-lit obsidian-parchment surface (`linear-gradient(180deg, #161922 0%, #0d1017 100%)` with warm brass inner hairline `#d4af37/25`). Features bold amber ability title (`10px` std / `13px` lg), high-contrast `#f1f5f9` rules text (`9.5px` std / `12px` lg), metallic keyword chips, and muted italic flavor quote (`large` & `standard` only). |
| **9** | **Attack Medallion** (`CHARACTER` & `EQUIPMENT` bonus) | Bottom-Left Corner (`34×34px` std, `48×48px` lg, `26×26px` compact) | **Character:** Cast-brass 8-tooth studio gear-cog & sword medallion with crimson-amber enamel core (`#f59e0b` → `#b91c1c`).<br>**Equipment:** Machined steel-and-amber `+ATK` torque-wrench badge (`+2`) when `attackBonus > 0`.<br>**Incident / Policy:** Omitted (never shows `0/0`). |
| **10** | **Health Medallion** (`CHARACTER` & `EQUIPMENT` bonus) | Bottom-Right Corner (`34×34px` std, `48×48px` lg, `26×26px` compact) | **Character:** Sculpted hexagonal flight-case shield medallion in deep ruby-emerald enamel (`#10b981` / `#e11d48`) with raised rivets. Switches to a glowing cyan-quartz double ring when `staminaBuffer > 0`.<br>**Equipment:** Machined `+HP` armor-plate badge (`+2`) when `healthBonus > 0`. |
| **11** | **Rarity Gem (11a) & Special Designation Badge (11b)** | **11a:** Center of Type/Classification Collar<br>**11b:** Top-Right of Artwork Bezel | Strictly separated into two orthogonal visual channels (detailed in Section 6 below). |

---

## 5. MATERIAL, TEXTURE & LIGHTING SPECIFICATIONS

To achieve a tactile physical presence purely via CSS/SVG (with zero heavy bitmap downloads or external dependencies), all surfaces follow a **Top-Left Studio Key Light (`315°` / `135°` gradient axis)** with a cool blue rim light (`#38bdf8`) and warm tungsten bounce (`#f59e0b`).

### 5.1 Material Palette & Surface Tokens

| Material Name | Usage on Card | Base Gradient / Color Stops | Specular Highlight (`Top/Left`) | Shadow Bevel (`Bottom/Right`) |
| :--- | :--- | :--- | :--- | :--- |
| **Forged Dark Iron** | Outer chassis body & recessed channels | `180deg: #262c3a 0%, #171b24 45%, #0c0f14 100%` | `inset 0 1.5px 1px rgba(255,255,255,0.28)` | `inset 0 -3px 6px rgba(0,0,0,0.92)` |
| **Antique Studio Brass** | Character/Policy bolsters, nameplate rim, medallion bezels | `135deg: #fef08a 0%, #d4af37 35%, #9a6f1a 75%, #5c3d08 100%` | `1px solid rgba(254,240,138,0.75)` | `1px solid rgba(45,26,4,0.95)` |
| **Brushed Gunmetal Titanium** | Equipment outer frame, `COMMON` rarity rail, rivets | `135deg: #e2e8f0 0%, #94a3b8 40%, #475569 78%, #1e293b 100%` | `1px solid rgba(248,250,252,0.6)` | `1px solid rgba(15,23,42,0.95)` |
| **Verdigris Emerald Bronze** | `UNCOMMON` inner rarity rail & gem socket | `135deg: #a7f3d0 0%, #10b981 45%, #047857 80%, #064e3b 100%` | `0 0 10px rgba(16,185,129,0.45)` | `inset 0 -2px 4px rgba(2,44,34,0.9)` |
| **Cobalt Arcane Sapphire** | `RARE` inner rarity rail, Shift crystal, studio tally accents | `135deg: #bae6fd 0%, #0ea5e9 40%, #0369a1 78%, #0c4a6e 100%` | `0 0 14px rgba(14,165,233,0.65)` | `inset 0 -2px 5px rgba(8,47,73,0.95)` |
| **24k Supervisor Sovereign Gold** | `SUPERVISOR` classification crest & upper shoulder filigree | `135deg: #fffbeb 0%, #fbbf24 30%, #d97706 70%, #78350f 100%` | `0 0 20px rgba(251,191,36,0.55)` | `inset 0 -2px 5px rgba(69,26,3,0.95)` |
| **Anodized Crimson Hazard** | `INCIDENT` hazard clamps & Attack core | `135deg: #fecdd3 0%, #f43f5e 40%, #be123c 78%, #4c0519 100%` | `0 0 12px rgba(244,63,94,0.5)` | `inset 0 -2px 5px rgba(76,5,25,0.95)` |

---

## 6. MANDATORY RARITY, CLASSIFICATION & `★ UNIQUE` BADGE PRESENTATION

Per Section 5 of the Director's instructions, the visual design enforces a **strict 4-way visual separation** between **Rarity**, **Special Designation (`UNIQUE`)**, **Card Type**, and **Character Classification**:

### 6.1 Canonical Rarity (`COMMON` | `UNCOMMON` | `RARE`)
- **Where It Appears:**
  1. **The Central Rarity Gem (`11a`):** Embedded in the center of the sub-nameplate collar ribbon.
  2. **The Inner Raised Trim Rail (`2`):** The `2px` inner metallic bezel surrounding the artwork window.
- **Visual Encoding:**
  - **`COMMON`:** Brushed silver-pewter inner rail (`#94a3b8`) + polished iron-silver cabochon gem.
  - **`UNCOMMON`:** Burnished emerald-bronze inner rail (`#10b981`) + faceted jade-emerald gem with subtle green inner glow.
  - **`RARE`:** Illuminated cobalt-sapphire & silver inner rail (`#38bdf8`) + faceted royal-blue sapphire diamond gem (`#0284c7` → `#bae6fd`).

### 6.2 Independent `★ UNIQUE` Special Designation Badge
- **Rule Enforced:** `UNIQUE` is **never** rendered as a rarity gem in the center crossbar and **never** overrides the card's `COMMON` / `UNCOMMON` / `RARE` inner trim rail.
- **Approved Visual Treatment:**
  - Uses the compact **`★ UNIQUE`** pill badge (`background: linear-gradient(135deg, #1e1b4b 0%, #0f172a 100%)`, `border: 1.5px solid #fbbf24`, `box-shadow: 0 2px 8px rgba(0,0,0,0.85), 0 0 10px rgba(251,191,36,0.35)`).
  - Typography: Gold star icon (`★` `#fde047`) + `UNIQUE` in `7.5px` (`standard`) / `9.5px` (`large`) bold tracked monospace (`#fef3c7`).
  - **Placement:** Anchored cleanly at the **top-right of the artwork bezel** (sitting immediately to the left of the `(i)` Inspect button when interactable). At `compact` size (`112×160px`), it condenses cleanly to a high-contrast **`★ UNIQUE`** micro-pill (`6.5px`) so it remains unmistakable without occluding the portrait face.

### 6.3 Character Classifications (`SUPERVISOR` | `WORK STUDY` | `FACULTY`)
- **Rule Enforced:** Classifications belong exclusively to `CHARACTER` cards and **do not alter the center Rarity Gem**. A `SUPERVISOR` or `FACULTY` card displays its true rarity gem (`COMMON`, `UNCOMMON`, or `RARE`) in the crossbar while expressing its classification structurally:
  - **`SUPERVISOR`:** Sculpted 24k gold studio-crest arch crowning the top of the artwork window (`Crown` emblem + twin audio-meter wing flourishes) + `SUPERVISOR` classification tag on the sub-nameplate collar.
  - **`WORK STUDY`:** Standard cast-brass & gunmetal studio bolster arch + `WORK STUDY` classification tag on the sub-nameplate collar.
  - **`FACULTY`:** Burnished copper-and-brass academic lecture-hall corner brackets with a subtle laurel engraving + `FACULTY` classification tag on the sub-nameplate collar.

---

## 7. DISTINCT CARD-FAMILY VARIATIONS

All four card families share the same outer dimensions, corner radius (`18px`), top-left Shift Quartz Gem, and top-left lighting model so they clearly belong to **BOOKING WARS**, while using distinct silhouette geometry, artwork aperture shapes, and footer treatments:

| Feature | 1. `CHARACTER` Cards | 2. `EQUIPMENT` Cards | 3. `INCIDENT` Cards (`Webco`) | 4. `POLICY` Cards |
| :--- | :--- | :--- | :--- | :--- |
| **Fantasy-Humber Metaphor** | *Guild Technician / Faculty / Supervisor ID Portrait* | *Machined Studio Gear Rig & Flight-Case Attachment* | *Catastrophic Webco Hazard & Arcane Voltage Surge* | *Gilded Administrative Decree & Clipboard Mandate* |
| **Outer Frame Material** | Warm cast brass bolsters over dark forged iron (`#1c1917` / `#d4af37`) | Brushed gunmetal titanium with 8 exposed hex bolts & mounting brackets (`#1e293b` / `#94a3b8`) | Dark volcanic obsidian with crimson-and-amber hazard corner clamps (`#2a0a10` / `#f43f5e`) | Burnished archival bronze & warm mahogany ledger rails (`#271c10` / `#eab308`) |
| **Artwork Window Shape** | **Crowned Arch Aperture** (curved upper arch, flat lower sill) | **Octagonal Technical Viewport** (`45°` chamfered corners with caliper tick marks) | **Jagged / Clipped Hazard Viewport** (subtle top/bottom caution-striped bevel) | **Framed Document Portal** (rectangular portrait with decorative corner flourishes) |
| **Nameplate Design** | Arched cast-brass ribbon banner curving upward in the center | Bolted rectangular anodized steel spec-plate with left/right screw heads | Urgent angled dispatch stamp bar with crimson warning piping | Gilded institutional scroll header with a red-and-gold wax seal accent |
| **Rules Text Panel** | Dark obsidian-parchment work-order well | Subtle cyan blueprint-grid schematic plate (`bg-blueprint-grid`) | Dark ember panel with subtle caution-hatch top border | Warm parchment-tinted directive tablet (`bg-institutional-parchment`) |
| **Bottom Corner Medallions & Footer** | **Left:** Gear-Blade Attack Medallion<br>**Right:** Flight-Case Shield Health Medallion | **If `ATK/HP > 0`:** Left `+ATK` Torque Badge & Right `+HP` Armor Plate (`.ccg-equip-bonus-pill`) connected by a **`GEAR ATTACHMENT`** clamp bar.<br>**If `0/0`:** Centered **`⚙ GEAR ATTACHMENT`** hardware plate. | **No Stat Circles.** Full-width sculpted **`⚡ DISRUPTIVE INCIDENT`** hazard clamp footer. | **No Stat Circles.** Full-width gilded **`📜 ADMINISTRATIVE DIRECTIVE`** seal footer. |

---

## 8. SMALL-SIZE READABILITY & LEVEL-OF-DETAIL (LOD) RECOMMENDATIONS

### 8.1 Three-Tier Responsive LOD Matrix

| Visual Feature | Tier 1: `large` (`304×430px` Inspector) | Tier 2: `standard` (`192×272px` Collection) | Tier 3: `compact` (`128×184px` / `112×160px` Hand & Deck Builder) |
| :--- | :--- | :--- | :--- |
| **Outer Frame & Corner Bolsters** | Full `8px` layered bezel, 8 engraved rivets, corner filigree & blue conduit glow | `5px` layered bezel, 4 corner bolsters, crisp top-left specular bevel | `3.5px` high-contrast bezel, simplified 4 corner bolsters, micro-rivets hidden |
| **Artwork Window Height** | `44%` (`189px`) with inner lens/arch detail | `42%` (`114px`) with recessed shadow bevel | **`45%` (`72px–83px`)** — maximized so character faces stay recognizable in hand |
| **Central Nameplate** | `14px` bold title, full embossing & side rivets | `11px` bold title (`truncate`), clean brass border | `9.5px` extrabold title (`truncate`), high-contrast dark backing (`#020617/95`) |
| **Type & Classification Collar** | Full text: `CHARACTER · WORK STUDY · STUDENT` + `16px` Rarity Gem | Full text: `Work Study · Student` + `13px` Rarity Gem | Condensed: `[Dept Color Dot] Work Study` + `11px` Rarity Gem |
| **`★ UNIQUE` Badge** | Full pill: `★ UNIQUE` (`9.5px` gold tracked) | Compact pill: `★ UNIQUE` (`7.5px`) | Micro-pill: `★ UNIQUE` (`6.5px`) at top-right of artwork window |
| **Rules Text & Keywords** | `4`-line clamp (`12px`), all keyword chips, full italic flavor quote | `3`-line clamp (`9px`), up to 2 keyword chips, 1-line flavor quote | **`2`-line clamp (`8px` / `8.5px`)**, max 2 compact keyword pills, **flavor text hidden** |
| **Shift, Attack & Health Medallions** | `46×46px` (`22px` numbers) with full gear/shield relief | `32×32px` (`14.5px` numbers) with double metallic rim | **`26×26px` (`12.5px` numbers)** — oversized relative to frame so numbers pop across the table |

### 8.2 Fixing the `HandFan` & `DeckBuilder` Corner Badge Collisions
- **In `DeckBuilderScreen.tsx` (`lines 727–740`):** Move the external `Physical` and `1 / 2` deck-count pills to a dedicated mini status strip directly below the card (matching `CardCollectionScreen.tsx:508-533`) or dock them at the bottom-center of the artwork window so the top-left Shift crystal and top-right `(i)` button are never covered.

---

## 9. HOVER, SELECTION, DISABLED & INSPECTOR STATE SPECIFICATIONS

| Visual State | Trigger / Context | Frame, Lighting & Motion Specification |
| :--- | :--- | :--- |
| **1. Normal (Idle Collectible)** | Default in Collection, Deck Builder, or unplayable in Hand | Grounded cast shadow (`0 14px 30px -6px rgba(0,0,0,0.88)`), resting top-left metallic specular highlight, steady inner rarity trim glow. |
| **2. Playable in Hand (`isPlayable`)** | Player has sufficient Shift (`shiftAvailable >= card.shiftCost`) and legal targets during Action Phase | Outer conduit channel and Shift Quartz Gem emit a crisp **Studio Tally Emerald Aura** (`0 0 16px rgba(16,185,129,0.75)`, `ring-2 ring-emerald-400/90`). |
| **3. Hovered (`:hover`)** | Cursor over card in Collection, Deck Builder, or Hand | Card elevates smoothly (`translateY(-8px) scale(1.035)` in grids; straightens to `0deg` and rises `26px` in `HandFan`), shadow deepens (`0 24px 48px -8px rgba(0,0,0,0.95)`), and a subtle specular glint sweeps across the metallic bezel. |
| **4. Selected / Authorized (`isSelected`)** | Card clicked in Hand for deployment, targeting, or Booking Queue reservation | High-intensity **Tungsten Gold Command Halo** (`ring-3 ring-amber-400`, `0 0 28px rgba(245,158,11,0.9)`), elevated `-translate-y-3 scale-[1.06]`, and animated pulsing power trace along the inner frame conduit. |
| **5. Disabled / Unplayable / Exhausted** | `isExhausted` (`ON BREAK`), `unplayableCardIds` (0 valid targets), or `isMaxed` (`2/2` in Deck Builder) | Desaturated (`saturate-[0.55] opacity-75`), inner conduit glow extinguished. When `isExhausted`, displays a physical **stamped brass/slate `"ON BREAK"` lockout tag** across the lower aperture rather than blurring the entire card. |
| **6. `UNIQUE` Card State** | Any card with `UNIQUE` special designation | Displays the independent **`★ UNIQUE`** gold-on-obsidian badge at the top-right of the artwork bezel + a subtle diagonal prismatic micro-shimmer on the inner metal bezel (while preserving its `COMMON`/`UNCOMMON`/`RARE` center gem). |
| **7. Enlarged Inspector (`size="large"`)** | `CardInspectorModal.tsx` (`304×430px`) | Scales **all** sub-elements proportionally (`46×46px` Shift gem and stat medallions, `16×16px` rarity gem, `4`-line unclipped rules text, full satirical flavor quote, visible micro-rivets and engraved frame markings). |

---

## 10. EXISTING COMPONENTS LIKELY AFFECTED BY A FUTURE IMPLEMENTATION

When the Director authorizes implementation in a future stage, the following UI/presentation files (and **zero** `src/engine/` files) will be involved:
1. [src/ui/components/CardView.tsx](./src/ui/components/CardView.tsx)
2. [src/index.css](./src/index.css) (`lines 1150–1736`)
3. [src/ui/components/BoardMinionTile.tsx](./src/ui/components/BoardMinionTile.tsx)
4. [src/ui/components/CardInspectorModal.tsx](./src/ui/components/CardInspectorModal.tsx)
5. [src/ui/screens/DeckBuilderScreen.tsx](./src/ui/screens/DeckBuilderScreen.tsx) (`lines 727–740`)
6. [src/ui/components/battlefield3d/utils/cardTextureGenerator.ts](./src/ui/components/battlefield3d/utils/cardTextureGenerator.ts)
7. [src/ui/archive/tests/stage3f_card_presentation.test.ts](./src/ui/archive/tests/stage3f_card_presentation.test.ts) & [src/ui/archive/tests/stage_v1_visual_overhaul.test.ts](./src/ui/archive/tests/stage_v1_visual_overhaul.test.ts)

---

## 11. POTENTIAL CONFLICTS & DEPENDENCIES WITH THE STAGE 9 RECONCILIATION

1. **`RARE` vs. `UNIQUE` Normalization (`cardAccessors.ts:21-35` & `cardCompatibilityValidator.ts:442`):** Currently, `normalizeCardRarity()` maps `'RARE'` and `'UNIQUE'` to `'UNIQUE'`, and includes `'SUPERVISOR'` in the rarity enum. The visual card frame should consume a pure presentation helper (`getCardVisualTaxonomy(card)`) that cleanly separates `visualRarity` (`COMMON` | `UNCOMMON` | `RARE`), `isUniqueDesignation` (`★ UNIQUE`), `visualCardType`, and `visualClassification` (`SUPERVISOR` | `WORK STUDY` | `FACULTY`) without altering any underlying Stage 9 data model or validation logic until authorized.
2. **`CHARACTER` Type Label vs. Classification (`CardView.tsx:119-127`):** `getCardTypeDisplayName('CHARACTER')` currently returns `'Work Study'` for all Characters (including Supervisors and Faculty). Keeping `getCardTypeDisplayName()` intact for screen filter tabs while using a dedicated classification label on the card frame itself prevents breaking any existing filter-tab tests.
3. **Equipment Bonus Badges vs. Character Stat Medallions:** Existing SSR tests (`stage3f_card_presentation.test.ts:117-118`) assert that Equipment cards do not render `.stat-medallion-attack` or `.stat-medallion-stamina`. Equipment cards with `+ATK` / `+HP` bonuses should use a distinct `.ccg-equip-bonus-pill` class.

---

## 12. PROPOSED IMPLEMENTATION SEQUENCE (FOR LATER AUTHORIZATION)

1. **Phase V2.0 — Pre-Work Baseline & Physical Backup:** Verify baseline test suite, `npx tsc --noEmit`, and `npm run build`, and create a timestamped backup in `/tmp/`.
2. **Phase V2.1 — Visual Taxonomy Presentation Helper & CSS Frame Tokens (`src/index.css`):** Add the pure visual taxonomy helper and Concept B layered metallic frame classes, bolsters, recessed artwork aperture, central nameplate, and Gear-Blade / Flight-Case Shield medallions.
3. **Phase V2.2 — `CardView.tsx`, `CardInspectorModal.tsx` & `DeckBuilderScreen.tsx` Multi-Scale Upgrade:** Implement the 3-tier LOD anatomy across `compact`, `standard`, and `large`, scale `size="large"` medallions proportionally, and relocate the Deck Builder `Physical` / `1/2` overlay pills below the card corners.
4. **Phase V2.3 — `BoardMinionTile.tsx` & 3D `cardTextureGenerator.ts` Synchronization:** Align 2D and 3D board tokens with Concept B's medallions, department colors, and `★ UNIQUE` badge.
5. **Phase V2.4 — Automated Regression & 7-Viewport Live Browser Verification Gate:** Verify 100% test pass rate, `0` TypeScript errors, clean build, and live 7-viewport visual inspection.

---

## 13. VISUAL ACCEPTANCE CHECKLIST

- [ ] **1. Source Artwork Integrity:** 100% of official `.jpg` illustrations, imported IndexedDB physical scans (`blob:...`), `CardArtFallback` SVGs, and user `artworkPositioning` (`panX`, `panY`, `zoom`) render inside the recessed artwork window without cropping, stretching, or altering source files.
- [ ] **2. Layered Physical Depth:** Cards exhibit distinct outer cast-metal borders, corner bolsters/rivets, a recessed inner trim channel, a deep-set artwork aperture, an integrated dimensional nameplate, and a high-contrast lower rules plaque.
- [ ] **3. Artwork Focal Prominence:** The artwork window occupies `>= 42%` of card height (`>= 45%` in `compact` hand size) and remains the unmistakable visual focal point.
- [ ] **4. Distinct Card-Family Silhouettes:** `CHARACTER`, `EQUIPMENT`, `INCIDENT`, and `POLICY` have unmistakable hardware silhouettes while sharing one cohesive **BOOKING WARS** frame language.
- [ ] **5. Canonical Rarity Encoding (`COMMON` | `UNCOMMON` | `RARE`):** Rarity is communicated via the inner metallic trim rail and the central crossbar Rarity Gem (`Pewter Silver`, `Emerald Bronze`, `Cobalt Sapphire`).
- [ ] **6. Independent `★ UNIQUE` Badge:** `UNIQUE` is rendered exclusively via the compact gold-on-obsidian **`★ UNIQUE`** badge (never as a center rarity gem and never overriding the card's rarity trim).
- [ ] **7. Classification vs. Rarity Separation:** `SUPERVISOR` is rendered as a Character classification (24k gold upper crown arch + `SUPERVISOR` classification tag) rather than a rarity gem.
- [ ] **8. Classification vs. Card Type Separation:** `WORK STUDY` and `FACULTY` are displayed as Character classifications alongside `CHARACTER`, never mislabeling Supervisors/Faculty as `"Work Study"`.
- [ ] **9. Dimensional Corner Medallions:** Top-left Shift Quartz Gem, bottom-left Gear-Blade Attack Medallion, and bottom-right Flight-Case Shield Health Medallion break the inner frame line with crisp tabular numerals and zero `0/0` medallions on non-Character cards.
- [ ] **10. Proportional Scale in Inspector (`size="large"`):** In `CardInspectorModal` (`304×430px`), medallions and typography scale up proportionally (`46×46px` medallions).
- [ ] **11. Small-Size Gameplay Legibility (`size="compact"` & `BoardMinionTile`):** At `112×160px` and `80×104px`, micro-clutter and flavor text drop away cleanly so Shift cost, portrait face, title, and Attack/Health numbers remain sharp at `1366×768` and `900×700`.
- [ ] **12. Zero Badge Collisions in Deck Builder & Hand:** External `Physical` and `1 / 2` deck-count badges never overlap the top-left Shift crystal or top-right `(i)` Inspect button.
- [ ] **13. Tactile Interactive States:** Normal, Playable, Hovered, Selected, and Exhausted (`ON BREAK`) states transition smoothly with `0` pointer hit-test regressions.
- [ ] **14. Zero Regressions Across Existing Test Suites:** All SSR and behavioral tests, `npx tsc --noEmit`, and `npm run build` pass with 0 errors.
