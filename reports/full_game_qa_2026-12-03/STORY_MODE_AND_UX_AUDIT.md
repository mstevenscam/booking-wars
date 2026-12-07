# Story Mode UX 2.0, UI, 2D/3D Battlefield & Accessibility Audit
## BOOKING WARS — Full-Game QA Review (2026-12-03)

**Live Client Verified:** `http://localhost:3000/` (`1440×900` desktop viewport)  
**Console Errors:** **0** | **Page Errors:** **0** | **User Data Impact:** **Zero** (`Roster #2`, `Roster #3`, Story save `Clerk: matthew`, and IndexedDB untouched)

---

## 1. Story Mode UX 2.0 ("The Living Booking Centre") Audit

- **Story Hub & Identity:** Verified live (`final_step_39.png`) and via SSR/unit tests (`story_ux2_living_booking_centre.test.ts` 5/5 pass). Displays `Clerk: matthew · ROOKIE`, `Campaign Card Vault (16 / 26)`, `0 / 24 Encounters`, `MATT · BOOKING CENTRE SUPERVISOR` with bespoke Flow artwork (`matt_default.png`), Stage 1 `The Equipment Emergency` encounter art, and interactive `The Semester Journey` map.
- **Asset Protection & Portrait Contract:** All 17 optimized UX 2.0 assets are verified valid; `storyMatchLauncher.ts`, `storyAssetResolver.ts`, and `campaign.ts` remain untouched to preserve `story_narrative_reboot.test.ts` (including Battle HUD `.svg` portrait fallback contract).
- **Stage 1–8 Integrity:** Agent F verified all **24 / 24** campaign encounters validate cleanly and complete AI turns without stalling.

---

## 2. Main Menu, Deck Builder & Launch Flow

- **Before Fix:** `MainMenuScreen.tsx` checked only `totalCount === 30`, labeling the user's saved 30-card `New Shift Roster #2` (which contained **4 Supervisors**, illegal under the 1-Supervisor limit) as **`"Ready to Deploy"`**. Launching a skirmish failed, leaving players with no quick Starter Deck option inside the modal.
- **After Fix:**
  - `MainMenuScreen.tsx` now calls `savedDeckService.resolveDeck(deck, catalogCards)`.
  - Verified live (`step_4_shot_1.png`): `New Shift Roster #2` accurately displays **`"30 Cards · Deck contains 4 Supervisor cards (maximum 1 allowed)."`**; `New Shift Roster #3` displays **`"0 Cards · Deck has 0 cards..."`**; and an explicit **`Official Starter Deck` (`SET 1`)** card is pre-selected cleanly without mutating user saved decks.
  - All roster, difficulty, and arena selector cards in `"Start a New Game"` are now semantic `<button type="button">` elements (accessible keyboard navigation).
- **Remaining UX Polish Observed (`step_4_shot_1.png`):**
  - Long validation messages truncate at card width with ellipsis (`...maximum 1 allowe...`); Section 3 (`Battlefield Arena Environment`) sits slightly below the initial modal fold at `1440×900`, requiring a brief scroll inside the modal.

---

## 3. Card Collection, Inspector & Archive Lifecycle

- **Before Fix:** `CardInspectorModal.tsx` passed only 2 arguments to `getCardTypeDisplayName(card.cardType, true)`, causing Supervisors like **`Avery Chen, Floor Coordinator`** to render **`WORK STUDY`** instead of **`SUPERVISOR`** in the inspector header. Additionally, `ArchiveCardDetailModal`, `LinkScansModal`, and `CreatePlayableCardModal` could leak `URL.createObjectURL` blobs on fast close/switch races, and `CardCollectionScreen` double-released leased artwork on delete+unmount.
- **After Fix:**
  - Verified live (`step_8_shot_1.png`): `CardInspectorModal` displays **`UNASSIGNED · SUPERVISOR`** matching Avery Chen's gold Supervisor card frame (`101` cards loaded in Collection, 0 errors).
  - Cancellation guards revoke orphaned object URLs immediately in all 3 archive modals; `LinkScansModal` clears stale selections when closed; `CardCollectionController.releaseLeasedArtwork()` prevents double release on deletion.

---

## 4. Live Match Playthrough: 2D Board vs 3D Tabletop Arena

Executed a real multi-turn Live Skirmish Match (**Official Starter Deck** vs **Level 3: Technologist**, Film Studio arena):
- **Turn 1 (`step_14_shot_1.png`):** Initialized cleanly at `30 / 30` HP, 4-card hand (`1/1 Shift`), empty Booking Queue, 5 lanes. Played `Mandatory Coffee Break` (`2 Shift`), AI executed Turn 1 (`Cebastian Roberts FRONT` 1/1 + queued `Weekend Overtime Mandate`) and cleanly handed back control.
- **Turn 2:** Executed `DIRECT STRIKE — 2` (`30 -> 28` Enemy HP), queued `Laminated Pass Holder`, AI equipped `Master Override Keycard` (`Cebastian Roberts FRONT` -> `3/2`) and attacked (`30 -> 27` P1 HP).
- **Turn 3 (`step_32_shot_1.png`):** Deployed `Waitlist Courier` (`2/2` Rush/Infiltration) to Bay 3 (`CENTRE DESK VIP`), toggled `2D BOARD` -> **`3D ARENA`** WebGL canvas (`1280×422`), rendered Plinth + Film Studio props + 3D medallions cleanly (`0` WebGL/console errors), toggled back to `2D BOARD`.
- **3D Code Repairs Verified:** `TabletopPlinth.tsx` now reads `popup?.kind ?? popup?.type` (`buf` / `morale` / `hp` colors), and `cardTextureGenerator.ts` renders `0`-cost cards as `0` (`?? 1`) and repositions `🛡 SHIELD` below the Shift crystal (`(16, 104, 108, 34)`) to eliminate badge overlap.
- **SettingsScreen (`step_12_shot_1.png`):** Clarified `Turn Handoff Privacy Curtain` copy as saved preference for upcoming local hotseat play (`not used in single-player vs AI`), eliminating confusion while keeping `ds2b_settings_screen.test.ts` green.
