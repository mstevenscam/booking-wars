# Feature, Mechanic & Commercial Polish Recommendations
## BOOKING WARS — Full-Game QA Review (2026-12-03)

> All items below are **design & engineering recommendations for future development** — intentionally excluded from today's bugfix pass to respect strict scope boundaries.

---

## 1. Gameplay & Deckbuilding UX Enhancements

1. **Multi-Equipment Attachment Sub-Picker Modal (`P2` Quality-of-Life):**
   - When an opposing minion holds **2** attached Equipment cards (`max 2` slots), casting `Equipment Recall Notice` (`ABILITY_WORKAROUND`) or `Gear Requisition` (`ABILITY_GEAR_REQUISITION`) currently targets the first attachment by default at `matchBridge.ts:1047`.
   - *Recommendation:* Add a lightweight `EquipmentChoiceModal` (modeled on `DeckChoiceModal`) showing both attached Equipment cards so players can choose specifically which item to bounce/destroy/steal.
2. **Collection & Skirmish Card Pool Depth (`OFFICIAL_SET_1_CARDS`):**
   - Official Set 1 currently contains 26 cards: 5 Supervisors + 4 non-Supervisor Characters + 6 Equipment + 7 Incidents + 4 Policies. Because Skirmish enforces `max 2` copies, a player with zero imported cards has at most **9 Characters** out of 30 cards unless using `createDefaultStarterDeck()` (`16` Characters? Actually starter repeats Official Set 1 + starter spec).
   - *Recommendation:* Author an **Official Set 2 ("Night Shift Expansion")** with 8–10 additional non-Supervisor Characters (e.g. `1`-cost & `3`-cost curve fillers, `Temp Intern` generators, and utility Faculty) so pure-official decks have rich curve variety without relying on custom imports.
3. **3D Battlefield Inspect & Hover Parity (`MinionPedestal.tsx`):**
   - `2D BOARD` shows the crisp `board-minion-hover-tooltip` breaking down Ability text, attached Equipment stats, and Silenced/Suppressed state; `3D ARENA` shows stat medallions cleanly (`step_32_shot_1.png`) but lacks hover card detail tooltips.
   - *Recommendation:* Anchor a lightweight floating tooltip or right-click inspect trigger on 3D `MinionPedestal` hover matching 2D `BoardMinionTile`.
4. **Main Menu Quick-Start Validation Guard (`App.tsx`):**
   - If the active saved roster in `localStorage` is illegal (e.g., 4 Supervisors) or deleted, `"Start a New Game"` now gracefully defaults to `"Official Starter Deck"`, whereas the top-level Quick-Start CTA still invokes `handleLaunch()` with the active ID (`App.tsx:518`).
   - *Recommendation:* Validate `activeDeck` in `executeAppLaunchMatch` or offer a one-click `"Launch with Official Starter Deck"` fallback inside the error prompt.

---

## 2. AI Intelligence & Difficulty Separation Roadmap

1. **Unify `executeAIOpponentTurn` (`BATCH`) with `getNextAIAction` (`STEP`):**
   - Right now `getNextAIAction` reads `profile.sequenceOptimization`, `profile.positionalAwareness`, and `profile.defensivePriorityWeight`, while `executeAIOpponentTurn` (used by batch harnesses) uses a separate older loop. Extracting one shared `stepSingleAIAction` decision core eliminates parity drift permanently.
2. **Real `lookaheadDepth = 1` Two-Ply Evaluator for Tiers 5–6 (`DEPARTMENT_HEAD` & `THESIS_DEFENCE`):**
   - `lookaheadDepth: 1` is defined on Tiers 5–6 but not yet wired into attack/play simulation. Adding a fast crack-back check (simulating opposing lethal threat + Guard requirements next turn before committing attackers or tapping out) will create genuine strategic separation above `TECHNOLOGIST`.
3. **Intentional First-Player / Second-Player Balancing Check (`CONFIG_D`):**
   - In 72 simulated `TECHNOLOGIST`-level mirror matches (`12` seeds × `6` tiers), Going First (`P1`) won `75%` of identical mirror games (`9/12` vs `3/12` for `P2`).
   - *Recommendation:* Playtest `CONFIG_E` (`2 Master Keys` for P2) vs `CONFIG_D` (`1 Master Key` for P2) across asymmetric Set 1 + imported decks before locking tournament rules.

---

## 3. Recommended New Card Abilities & Mechanics (Set 2 Candidates)

1. **`ABILITY_AUDIT_TRAIL` (Queue / Deck Recon):** Look at the opponent's next arriving queued ticket (or top 2 cards of opponent's deck) and optionally push 1 to the bottom (+1 Shift tax if queued).
2. **`ABILITY_EMERGENCY_BACKUP` (Queue Tempo Policy):** `"Once per turn, the first card you queue costs 1 less Shift (minimum 1)."` Rewards multi-turn Booking Queue planning.
3. **`ABILITY_CALL_IN_SICK` (Combat Trick Incident):** `"Swap target character's Attack and Health until End of Shift."` Creates counterplay against high-HP Front Desk Guards like `Marcus Vance` (`3/7`).
4. **`ABILITY_CROSS_TRAINED` (Department Synergy Passive):** `"While you control both a Work Study and a Faculty character, gains +1/+1."` Bridges Work Study swarm and Faculty finishers.
5. **`ABILITY_EXPRESS_LINE` (Direct Strike Synergy):** Policy or Supervisor passive granting `"Your Direct Strike costs 1 Shift instead of 2"`, turning the once-per-turn 2-damage Direct Strike button into an authentic burn win condition.

---

## 4. Card Balance & Text Polish Watchlist

- **Text Consistency:** Align `CANONICAL_ABILITY_CATALOG` description on `ABILITY_UNATTENDED_RODENT` (`Prof Helena Thorne`) with `officialSet1.ts` (`"(or enemy Supervisor if none)"`) and unify `'Shift Help'` vs `'Shift Extension (+2)'` on `ABILITY_BUDGET_REALLOCATION` so custom card authors searching either name don't accidentally unlink the `abilityId`.
- **Balance Watchlist:** `bw-s1-008` (`Prof Julian Vance`, 4c 3/5 + permanent `+1/+1`) delivers 4/6 worth of stats for 4 Shift, out-tempoing several 5-cost Supervisors; `bw-s1-023` (`Priority Queue Override`) + 6-cost queued units on Turn 3–4 warrants monitoring as imported pools expand.
- **Hotseat Pass-and-Play (`handoffCurtain`):** Implement the turn-transition privacy overlay in `BattlefieldScreen.tsx` when local 2-player mode is introduced so `SettingsScreen`'s toggle becomes active in-game.
