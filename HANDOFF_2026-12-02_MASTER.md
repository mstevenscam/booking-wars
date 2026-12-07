# BOOKING WARS — MASTER AI HANDOFF (2026-12-02)

**Document:** `/Users/stevensm/antigravity/Booking-Wars/HANDOFF_2026-12-02_MASTER.md`
**Written:** 2026-12-02, ~15:20 EST, by the Antigravity conversation `c1f08d11-f933-451b-ae00-5c88ad14d326` (the "Story/UX" conversation).
**Predecessor (untouched, historical):** `/Users/stevensm/antigravity/Booking-Wars/HANDOFF.md` (72 lines, last modified 2026-11-30 15:08). It was read in full and is reconciled below. It was NOT modified.
**Status of this document: NOT FINAL / NOT FULLY COMPREHENSIVE.** Several workstreams were run in *other* conversations that this author cannot read. See Section 19 (**CONVERSATION KNOWLEDGE STILL TO BE IMPORTED**).

### How to read the evidence labels used throughout

| Label | Meaning |
|---|---|
| **OBSERVED-NOW** | This author ran a command / read a file during this handoff (2026-12-02 ~15:15–15:18) and saw the result. |
| **DONE-BY-AUTHOR** | Work performed by this author's own conversation earlier today; evidence is in this conversation's transcript and on disk. |
| **USER-REPORTED** | Stated in the user's handoff request (copied from other conversations). Plausible, partly corroborated by files/backups/tests, **not independently re-audited**. |
| **UNKNOWN** | Cannot be established from accessible evidence. Do not guess. |
| Status words | APPROVED · IMPLEMENTED · VERIFIED · PROPOSED · SUPERSEDED · NOT AUTHORIZED · UNKNOWN |

---

## 1. Executive Summary

BOOKING WARS is a single-player digital collectible-card game (React 19 + Vite 8 + TypeScript, pure-TS engine) set in Humber College's HAMS Booking Centre. Work has been done across many separate Antigravity/ChatGPT conversations. As of 2026-12-02:

- **Story Mode** has a completed narrative reboot (3 acts / 8 stages / 24 encounters, 19 characters, 18 placeholder SVG portraits + Matt's PNG). IMPLEMENTED + VERIFIED (DONE-BY-AUTHOR, re-checked OBSERVED-NOW by tests).
- **Story Mode UX 2.0 ("The Living Booking Centre")** is at the **concept-art stage only**. Six artworks + contact sheet exist under `design_assets/story_mode_ux2_concepts/`. Three Google Flow character revisions (Vicky Kao, Eva, Jeff Winch) are **complete** and composited into the portrait sheet; **awaiting the user's visual approval**. **No UI implementation is authorized.**
- **Imported Card Special Ability Presets** (33 presets, 21/21 active Official Set 1 abilities covered) — USER-REPORTED complete; files and 6/6 focused tests OBSERVED-NOW.
- **Battlefield Animation Upgrade Phases 0–2** — USER-REPORTED complete; files, backups and 7/7 + 6/6 tests OBSERVED-NOW. **Phase 3 is NOT AUTHORIZED** and its old audit is stale.
- **"8 New Tactical Expansion Abilities" (#10 Check the Schedule etc.)** — a separate concurrent workstream whose files overlap Phase 3. Test file exists and passes 12/12 (OBSERVED-NOW). Its owner conversation, QA status and authorization state are **UNKNOWN**.
- **Test health caveat (new finding):** `npm test` runs only a registered subset (233 tests / 40 suites, all passing). A glob run of **every** `*.test.ts` file (135 files) reports **1444 tests, 132 failing**, all in older unregistered legacy test files. Root cause **UNKNOWN**. See Section 15/18.
- The Vite dev server (`npm run dev`, port 3000) was running as background task `task-32471` in this conversation.

**Do not start coding from this document.** Follow Section 20 first.

---

## 2. Project Identity and Vision

**Title:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE.

**Concept:** A serious-looking fantasy collectible-card game about an absolutely ridiculous Booking Centre war, set in a believable Humber/HAMS college and production-studio environment. Fantasy lives in presentation (framing, lighting, drama); the setting is a modern college media centre, **never a medieval castle**.

**Binding creative bar (from `BOOKING_WARS_ARENA_OPENING_MENU_DESIGN_APPROVAL.md`, 2026-11-25):** "A serious-looking fantasy game about an absolutely ridiculous Booking Centre war." Commercial fantasy-CCG polish; never a flat cartoon, generic web app, or "college administration dashboard." The user wants a polished commercial game, not a developer prototype.

**Tone/audience:** Workplace comedy with deadpan escalation; humour comes from treating ordinary Booking Centre problems (unbooked cameras, access agreements, parking tickets) as epic battles.

**Approved terminology** (user-supplied table; partially confirmed in code):

| Concept | Approved terminology | Code evidence (OBSERVED-NOW) |
|---|---|---|
| Card types | Work Study / Webco (spell) / Equipment / Policy | `src/engine/theme.ts` lines 46–47: `character: 'Work Study'`, `incident: 'Webco (spell)'` |
| Departments | Student / Tech / Anti Workstudy / CHAOS / 1/1 | **DISCREPANCY:** `src/ui/types.ts` still declares `Department = 'TECH' \| 'BOOKING' \| 'FACILITIES' \| 'ADMIN' \| 'CHAOS'`. Display-name mapping lives in `CardView.tsx` (`getDepartmentDisplayName`) — not re-audited. Treat user table as APPROVED; code mapping as UNKNOWN. |
| Shift Cost | **Shift Length** | `theme.ts` line 42 |
| Efficiency | **Attack** | Not confirmed (theme.ts line 40 still shows `'Efficiency'` in at least one theme block) — UNKNOWN which block is active |
| Stamina | **Health** | UNKNOWN (theme.ts line 41 `'Stamina'` seen in at least one theme block) |
| Morale | **Player Health** | `theme.ts` line 39 `player_health: 'Player Health'`; `MainMenuScreen.tsx` uses "Player Health" |

Engine internals still use legacy tokens (`shift_cost`, `efficiency`, `stamina`, `morale`, `character`, `incident`). The old `THEME_AND_TERMINOLOGY_SYSTEM.md` (Nov 13) documents Efficiency/Stamina/Influence/Gear/Incident — **SUPERSEDED** by the approved table above. Do not rename engine tokens; change display strings through the theme layer only.

**Other terminology/decisions found:** Story event is **Shorts Screening** (never "Winter Showcase"/"Showcase Day"); location is **Folly Room** (never "Foley Room"; code was grep-checked OBSERVED-NOW: zero "Foley" in `campaign.ts`); the player character in Story is **Rookie** (silent POV).

---

## 3. Current Overall Status Dashboard (as of 2026-12-02 ~15:18)

| # | Workstream | Status | Evidence level |
|---|---|---|---|
| A | Story Mode narrative reboot | IMPLEMENTED + VERIFIED | DONE-BY-AUTHOR; tests OBSERVED-NOW |
| B | Story Mode UX 2.0 concept art (6 artworks + Flow revisions) | CONCEPT COMPLETE, **awaiting user visual approval**; UI **NOT AUTHORIZED** | DONE-BY-AUTHOR; files OBSERVED-NOW |
| C | Imported-card ability presets | IMPLEMENTED + VERIFIED (reported) | USER-REPORTED; 6/6 OBSERVED-NOW |
| D0/D1 | Battlefield animation Phase 0+1 (attack choreography) | IMPLEMENTED + VERIFIED (reported) | USER-REPORTED; 7/7 OBSERVED-NOW |
| D2 | Battlefield animation Phase 2 (policy docks) | IMPLEMENTED + VERIFIED (reported) | USER-REPORTED; 6/6 OBSERVED-NOW |
| D3 | Battlefield animation Phase 3 (spells/abilities/equipment VFX) | **NOT AUTHORIZED**; old audit STALE | USER-REPORTED |
| E | "8 New Tactical Expansion Abilities" incl. #10 Check the Schedule | Code present, tests 12/12 pass; owner/QA/authorization **UNKNOWN** | OBSERVED-NOW (files/tests only) |
| F | Card Archive partition mismatch recovery (Nov 30) | **UNKNOWN current status** — last known: PROPOSED, needs authorization | Old HANDOFF.md |
| G | Story Mode Stage 3C acceptance / 6A–6D / post-6D polish | Completed (reports on disk) | DONE-BY-AUTHOR (summaries), reports OBSERVED-NOW |
| H | Main Menu / Arena Opening Menu (M1–M5) | Approved design record; later milestone backups exist (m2–m5) — implementation state **UNKNOWN** from this author's view; MainMenuScreen/ArenaCommandMenu exist | Partial |

---

## 4. Architecture and Technical Structure

**Stack (`package.json`):** ESM, React 19, Vite 8, TypeScript, Tailwind 4 (`@tailwindcss/vite`), `three` + `@react-three/fiber` + `@react-three/drei` (3D battlefield only, lazy-loaded), `lucide-react`, `motion`, `express`, `@google/genai`, `fake-indexeddb` (tests). Tests use `node --import tsx --test`. **No Playwright/Vitest/JSDOM** installed.

**Scripts:** `npm run dev` (Vite, port 3000, host 0.0.0.0) · `npm run build` (`vite build`) · `npm run lint` (`tsc --noEmit`) · `npm test` (20 registered test files) · `test:archive`, `test:engine`, `test:story`.

**Directory map (OBSERVED-NOW):**

| Path | Purpose |
|---|---|
| `src/engine/` | Pure TypeScript engine (PROTECTED): `abilities.ts`, `actions.ts`, `combat.ts`, `state.ts`, `turn_manager.ts`, `booking_queue.ts`, `balance.ts`, `card_importer.ts`, `match_simulator.ts`, `stamina_buffer.ts`, `theme.ts`, `index.ts`; tests in `src/engine/tests/` |
| `src/ui/animation/` | `combatTiming.ts`, `combatPresentation.ts` (Phase 1) |
| `src/ui/archive/` | Bridges & storage: `matchBridge.ts` (engine→visual state), `aiOpponent.ts`, `aiDeckBuilder.ts`, `cardBridge.ts`, `storage.ts` (IndexedDB `BookingWarsArchiveDB`), `savedDeckService.ts`, import/artwork modals; **tests in `src/ui/archive/tests/` (99 entries)** |
| `src/ui/story/` | Story framework: `schema.ts`, `validator.ts`, `campaignRegistry.ts`, `storyAssetResolver.ts`, `storyProgressService.ts`, `storyProgression.ts`, `storyDeckResolver.ts`, `storyMatchLauncher.ts`, `storySessionOrchestrator.ts`, `campaigns/_template/`, `campaigns/fall-of-the-booking-centre/campaign.ts` |
| `src/ui/screens/` | `MainMenuScreen`, `StoryModeScreen` (~102 KB), `BattlefieldScreen` (~213 KB), `DeckBuilderScreen`, `CardCollectionScreen`, `CardArchiveScreen`, `SettingsScreen`, `CommandCenterScreen` |
| `src/ui/components/` | `ActivePolicyDock.tsx`, `BoardMinionTile.tsx`, `DeckChoiceModal.tsx`, `HeroPortrait.tsx`, `CardView.tsx`, `CardInspectorModal.tsx`, `QueueConveyor.tsx`, `TopNavigation.tsx`, `AppErrorBoundary.tsx`, `arena/`, `battlefield3d/`, `battlefields/`, `ui/` |
| `src/ui/mock_controller.ts`, `officialSet1.ts`, `types.ts`, `settingsService.ts` | Demo/mock controller, 26 Official Set 1 cards (`bw-s1-001..026`), UI view types |
| `src/App.tsx`, `src/main.tsx`, `src/index.css` | Shell, Story session coordination, global styles |
| `public/assets/story/` | 19 files = `matt_default.png` (original) + 18 placeholder SVG portraits |
| `design_assets/` | `menu/reference/` (older), `story_mode_ux2_concepts/` (Section 10) |
| `docs/audio/`, `feature/phase-1b-equipment-subsystem/`, `scripts/fetch_hs_sfx.py` | Misc supporting material |
| Root `*.md` | ~100+ historical design/audit/report docs (PHASE_*, STAGE9_*, STAGE_*, OVERNIGHT_*, rules, schemas); `AGENTS.md`, `MULTI_AGENT_ENGINEERING_PROTOCOL.md` are binding |

**Engine/UI separation:** Engine never imports React/DOM/storage. UI converts engine state to view models in `matchBridge.ts` (`convertEngineToVisualState`). Story Mode launches matches via `storyMatchLauncher.ts` → `matchBridge` with `FIXED_ROSTER` opponent decks.

**Persistence:** localStorage keys `booking_wars_saved_decks_v1` (+ `_recovery_v1`), `booking_wars_client_settings_v1`, `booking_wars_story_progress_v1` (+ `_recovery_v1`), `booking_wars_playable_cards_v1`; IndexedDB `BookingWarsArchiveDB` (`archive_records`, `archive_binaries`, `derived_thumbnails`, `playable_definitions`). Story saves store only stage/encounter/reward IDs, unlocked card IDs, stats and `playerName` — **never** character IDs/names/titles/portraits/dialogue IDs (so narrative edits are save-safe). *Source: old HANDOFF.md + author's Story reboot inspection.*

**Card Archive gate:** `ArchivePasswordGate.tsx` locks the Card Archive screen per session. The access code is intentionally **not reproduced here**; see that file and the old `HANDOFF.md` if needed.

**Battlefield:** 2D default; optional 3D (`battlefield3d/`, lazy `React.lazy`, error boundary, quality manager). Dynamic 5–10 battlefield slots and 30-card deck construction are established requirements (see Section 14; not re-audited).

**Story architecture (reusable):** `CampaignDefinition` supports `guideCharacterId`, `playerTitle`, `actTitles`, `guideConfig`; the original campaign and a blank template both validate; alternate campaigns (different guide, no guide) render without Matt/"Rookie" (Stage 6B.5 tests).

---

## 5. Mandatory Development Rules

From `AGENTS.md` and `MULTI_AGENT_ENGINEERING_PROTOCOL.md` (both exist; binding) plus user preferences:

1. **Read first:** `HANDOFF*.md`, `AGENTS.md`, `MULTI_AGENT_ENGINEERING_PROTOCOL.md` before any task.
2. **No Git / GitHub** of any kind. Use `/tmp/` physical backups.
3. **Lifecycle (protocol §6):** Stage 0 baseline + timestamped `/tmp/` backup → implementation plan with file ownership and regression-test design → behavioural tests → verification gate (full tests, `npx tsc --noEmit` = 0 errors, `npm run build`, live browser check) → post-work backup + report.
4. **Read-only audit before significant implementation; explicit implementation authorization; stop at phase boundaries.** An old approval never authorizes a new phase.
5. **File ownership:** one owner per implementation file; **never two agents editing the same file at once**; shared interface files (`matchBridge.ts`, `types.ts`) serialized by the lead. Parallelism only for read-only work.
6. **Independent read-only QA** that is allowed (and required) to reject work; never instruct QA to rubber-stamp.
7. **Evidence standard:** distinguish executed-and-measured from assumed. Static source/string inspection, CSS-class-name existence, mock-only tests, SSR markup without handler execution, and "dev server is running" are **not** proof of behaviour.
8. **Protected (no change without explicit authorization):** pure-TS engine isolation; original card scans / Photoshop templates / `public/` binaries; IndexedDB stores and user saved decks (never clear/reset as a shortcut); no `blob:` URLs persisted; Google Drive sync/external APIs/telemetry stay disabled; **no dependency changes**; established campaign IDs/unlock relationships; established visual language (physical tabletop, sandstone chassis, warm brass diorama, card presentation) without an authorized redesign stage.
9. **Do not mutate IndexedDB or campaign saves during testing** (use `MemoryStoryStore`, `fake-indexeddb`). Browser QA should use an isolated preview origin (e.g. `127.0.0.1:4173`) and never `clear()` storage.
10. **Credits:** do not burn credits with unnecessary subagents/repeated audits.
11. **Secrets:** never copy `.env`/token values into docs or reports. (`.env` exists in the workspace root; contents deliberately not read for this handoff.)

**User working style:** direct practical recommendations; paste-ready Antigravity prompts; **one question at a time**; separate conversations per workstream with explicit file ownership; one coordinating main conversation; exact test counts and browser evidence; stop exactly at requested boundaries.

---

## 6. Completed Workstreams

### 6.1 Story Mode narrative reboot — see Section 9.
### 6.2 Story Mode UX 2.0 concept-art sprint (art only) — see Section 10.
### 6.3 Imported-card ability presets — see Section 13.
### 6.4 Battlefield animation Phases 0–2 — see Section 11.
### 6.5 Earlier Story stages (from old HANDOFF.md and on-disk reports, brain dir `c1f08d11-…`)
Stage 1/1.1 framework, Stage 2 campaign, 3A progression, 3A.1, 3B.1 UI, 3B.2A bridge/launcher, 3B.2B session orchestration, 3B.2C finish & flow, 3B.3 polish & safety, 3C readiness + acceptance test, 4B-1/4B-2 (deck builder, rewards, Campaign Card Vault), 6A (player identity, name lock, Matt), 6B (setup/check-in/finish commentary), 6B.5 (data-driven guide & metadata cleanup), 6D-A/B (Story UX redesign "Adventure Hub"), and the Post-Stage-6D autonomous polish pass (45 modified + 2 new files; report: `BOOKING_WARS_POST_STAGE_6D_POLISH_REPORT.md`; backups `/tmp/booking_wars_post6d_prework_20261201`, `/tmp/booking_wars_post6d_postwork_20261201`). Reports exist in `/Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/` (note: that directory is outside the workspace and is not listable by this agent's sandbox as a parent directory; individual files were listed).

### 6.6 Older engineering history (file names only; not re-audited)
Root docs and `/tmp` backups show earlier phases: Phase 1B (equipment subsystem), Phase 2A/2B/2C, Gate 1–4 work, Stage 4C AI, Stage 7 card mechanics, Stage 9 imported-collection/Official Set 1 design (many `STAGE9_*.md`), audio/SFX phases, overnight reliability runs, DS1/DS2 deck-builder/collection phases, M1–M5 main-menu milestones. Their conclusions are in the corresponding root `.md` files. **This handoff does not restate them; consult the files.**

---

## 7. Active Workstreams

| Workstream | What is pending | Blocker |
|---|---|---|
| Story Mode UX 2.0 | User visual approval of concept art (incl. the 3 revised portraits) | **User decision** |
| #10 "8 New Abilities" workstream | Owner/QA/authorization status unknown | Needs originating conversation |
| Battlefield animation Phase 3 | Reconciliation + fresh audit (Section 11.5) | Needs authorization |
| Card Archive recovery (Nov 30) | Last known: PROPOSED/awaiting authorization | UNKNOWN — see Section 19 |
| Unregistered legacy tests (132 failing) | Triage and either repair, retire, or register | Needs authorization (touches tests) |

---

## 8. Proposed and Not-Authorized Work

| Item | Status |
|---|---|
| Implementing Story Mode UX 2.0 (Cinematic Home, 8-stage Semester Journey, cinematic encounter cards, boss presentation, etc.) | **NOT AUTHORIZED** — user must approve concept art first |
| Replacing production SVG portraits with the generated concept portraits | **NOT AUTHORIZED** (concept art ≠ production assets) |
| Battlefield animation Phase 3 | **NOT AUTHORIZED** |
| Any change to `matchBridge.ts`/engine for ability attribution | **NOT AUTHORIZED** (and conflicts with concurrent #10 work) |
| Registering the 4 extra test files in `npm test` | PROPOSED only (see Section 18) |
| Fixing/retiring 132 failing legacy tests | PROPOSED only |
| Arena Opening Menu milestones (record says implementation not authorized as of 2026-11-25; later work unknown) | UNKNOWN |
| Stage 3C-era deferrals: `midMatchBarks`, `resolveStageBackdrop`, custom campaign audio stingers, destructive "Reset Campaign Progress" UI | PROPOSED/deferred per old HANDOFF.md (some may be superseded by 6A–6D; re-check) |
| Google Drive sync, external APIs, telemetry | NOT AUTHORIZED |

---

## 9. Detailed Story Mode Narrative Decisions

**Campaign:** `id: 'fall-of-the-booking-centre'`, `contentVersion '1.0.0'`, title **"The Fall of the Booking Centre"** (exact, preserved), subtitle "First Semester at the HAMS Booking Counter". `guideCharacterId: 'matt-supervisor'`, `playerTitle: 'Rookie'`. Acts: **Act I — The Rookie**, **Act II — Under Pressure**, **Act III — The Final Push**. 3 acts / 8 stages / 24 encounters (16 STANDARD + 8 BOSS). 80 dialogue sequences (8 stage intros + 24×3). 10 CARD_UNLOCK + 14 LORE_ENTRY encounter rewards + 2 completion rewards (`story_championship_fall_bc` deck, `lore-epilogue-master-ledger`). Starter pool: 16 Official Set 1 cards; provided deck `story_starter_fall_bc` ("Rookie Counter Shift Kit").

**Implementation file:** `src/ui/story/campaigns/fall-of-the-booking-centre/campaign.ts`. Rewritten 2026-12-02 ~10:54 (DONE-BY-AUTHOR). Structural skeleton (IDs, order, unlock DAG, difficulty, `FIXED_ROSTER` cards, reward IDs) was dumped to `/tmp/booking_wars_campaign_verbatim_skeleton.json` beforehand and verified programmatically identical afterwards; independent QA read-only audit PASSed all 5 gates.

**Unlock DAG:** Stage N requires Stage N−1 complete (linear); Stage 1 has no rule. Encounter order within stage 1→2→3.

| Stage ID | Title (current) | Encounter ID → opponent (title) · difficulty |
|---|---|---|
| `stage-01-first-shift` (Act I) | Opening Shift | `s1-e1-unusual-welcome` → First-Year Student ("The Equipment Emergency") FIRST_YEAR · `s1-e2-broken-reception` → Ignite ("The Claw Machine Pop-Up") FIRST_YEAR · `s1-e3-boss-gatekeeper` → Security Guard **BOSS** ("The Unlocked Door") WORK_STUDY → unlocks `bw-s1-002` Marcus Vance |
| `stage-02-work-study-revolt` (Act I) | Check-In Protocol | `s2-e1-walkout-dawn` → Senior Work-Study ("The Opening Shift Handoff") WORK_STUDY · `s2-e2-picket-line` → Megan Naylor ("The Risk Assessment Test") WORK_STUDY · `s2-e3-boss-kestrel` → Michael Gilman **BOSS** ("The Unconventional Test") WORK_STUDY → unlocks `bw-s1-003` Evelyn Frost |
| `stage-03-silent-systems` (Act II) | Soundstage Overload | `s3-e1-broken-network` → Cage Technologist ("The Red-Tagged Kit") WORK_STUDY · `s3-e2-security-override` → Susan Murry ("The Documentary Screening Test") TECHNOLOGIST → unlocks `bw-s1-013` · `s3-e3-boss-hex` → Garret Kerr **BOSS** ("The Folly Room Equipment Showdown") TECHNOLOGIST → unlocks `bw-s1-023` |
| `stage-04-iron-decree` (Act II) | The Management Check-In | `s4-e1-enforcement-wing` → First-Year Student ("Certified Gear Only") TECHNOLOGIST · `s4-e2-tribunal-shifts` → Senior Work-Study ("The Midterm Return Bottleneck") TECHNOLOGIST → unlocks `bw-s1-015` · `s4-e3-boss-voss` → Vicky Kao **BOSS** ("The Boss's Evaluation") TECHNOLOGIST → unlocks `bw-s1-004` Sloane Mercer |
| `stage-05-chaos-division` (Act II) | The Overtime Collision | `s5-e1-unstable-wing` → Ignite ("The Late Midterm Destress Pop-Up") TECHNOLOGIST · `s5-e2-experimental-ops` → Parking Enforcement ("The Cube Van Showdown") COORDINATOR → unlocks `bw-s1-022` · `s5-e3-boss-jester` → Media Comm & Film Prod **BOSS** ("The Studio Overtime Crisis") COORDINATOR → unlocks `bw-s1-005` Zeke Sterling |
| `stage-06-war-of-departments` (Act III) | Dead Week Crunch | `s6-e1-divided-front` → Security Guard ("The After-Hours Lockup") COORDINATOR · `s6-e2-broken-alliance` → Susan Murry ("The Buried Reservation") COORDINATOR → unlocks `bw-s1-026` · `s6-e3-boss-marshal` → Fourth-Year Thesis Student **BOSS** ("The Thesis Film Emergency") DEPARTMENT_HEAD |
| `stage-07-final-audit` (Act III) | Shorts Screening Crisis | `s7-e1-hall-records` → Megan Naylor ("Shorts Screening Safety Check") DEPARTMENT_HEAD · `s7-e2-audit-tribunal` → Garret Kerr ("The Live-Feed Audio Scramble") DEPARTMENT_HEAD · `s7-e3-boss-auditor` → **Eva** **BOSS** ("Shorts Screening Communications Crash") DEPARTMENT_HEAD → unlocks `bw-s1-009` Prof Helena Thorne |
| `stage-08-battle-for-booking-centre` (Act III) | The Final Clearance | `s8-e1-last-defenders` → First-Year Student ("The Final-Bell Return Rush") DEPARTMENT_HEAD · `s8-e2-original-order` → Michael Gilman ("Gilman's Pre-Finals Gauntlet") DEPARTMENT_HEAD · `s8-e3-boss-first-registrar` → **Jeff Winch** **FINAL BOSS** ("The Ultimate Academic Challenge") THESIS_DEFENCE |

(Stage/encounter **IDs deliberately retain legacy names** like `…-gatekeeper`, `…-hex`, `…-first-registrar` for save compatibility even though the narrative changed. Do not rename IDs.)

**19 characters (`characters` map keys):** `recruit-protagonist`, `matt-supervisor`, `first-year-student`, `ignite-rep`, `security-guard`, `senior-work-study`, `megan-naylor`, `michael-gilman`, `cage-technologist`, `susan-murry`, `garret-kerr`, `vicky-kao`, `parking-enforcement`, `s5-studio-clash`, `media-comm-lead`, `film-prod-lead`, `thesis-student`, `eva-producer`, `jeff-winch`.

**Approved narrative decisions (all preserved):**
- **Rookie = silent player POV** (zero spoken lines by `recruit-protagonist`; enforced by a test). Rookie is a *newly hired Booking Centre employee in their first semester*; do **not** invent backstory (not a graduating student, no forced calendar).
- **Matt** = guide; strict, procedural military-ops supervisor who becomes overwhelmed by communications at Shorts Screening. `matt_default.png` (original art) is protected; SHA-256 `9615079eaca1ba29a81d2a220752e6de8e8389ab271fd0502403e0f70168a340` (OBSERVED-NOW at 15:21; identical to the pre-reboot value recorded at 10:49).
- **Matt ↔ Security Guard rivalry** over the unlocked door (s1-e3, s6-e1).
- **Shorts Screening** is the only end-of-semester event name. Purged strings: "Winter Showcase", "Showcase Day", "Form 0", "Zero-Variance", "Master Booking Ledger", parenthetical tags like `(ADMIN)`.
- **Stage 7 boss = Eva** (`eva-producer`, "Showcase Producer"): friendly, enthusiastic, well-intentioned, overwhelmed by emails/texts/calls/schedule changes; **not a villain**. **Vicky Kao** steadies the schedule beside the Rookie when Matt hits overload.
- **Garret Kerr** keeps the exact spelling; location **Folly Room**. Win → Garret hauls his own gear; loss → Rookie hauls and sets up.
- **Susan Murry** exact spelling; ~4,847-email inbox gag.
- **Michael Gilman** deadpan; references *Death Bed: The Bed That Eats*, *Troll 2*, 1980s rock.
- **Stage 5 boss** = Media Communications vs Film Production: no villains, alternating `media-comm-lead` / `film-prod-lead` speakers, fair outcomes.
- **Ignite** walks away oblivious (s1-e2, s5-e1). **Parking Enforcement** loses the ticket to an empty bay (s5-e2). **Parking/Security/etc. are not evil.**
- **Jeff Winch** = final boss, fair, thorough; line "if you can't beat me, you can't graduate" refers to *his* standard, not the Rookie's status.
- `s1-e1` `postDefeatDialogue` must stay **1 line by `matt-supervisor`** (locked by tests).
- All 8 `stage.guideCheckIn` strings and `guideConfig.completionCheckIn` must contain "Rookie"; Stage 1 check-in starts "Welcome to your first shift, Rookie!" (locked by tests).

**Avatars:** 18 replaceable placeholder SVGs in `public/assets/story/` (`recruit_default.svg`, `first_year_student_default.svg`, `ignite_rep_default.svg`, `security_guard_default.svg`, `senior_work_study_default.svg`, `megan_naylor_default.svg`, `michael_gilman_default.svg`, `cage_technologist_default.svg`, `susan_murry_default.svg`, `garret_kerr_default.svg`, `vicky_kao_default.svg`, `parking_enforcement_default.svg`, `s5_studio_clash_default.svg`, `media_comm_lead_default.svg`, `film_prod_lead_default.svg`, `thesis_student_default.svg`, `eva_producer_default.svg`, `jeff_winch_default.svg`; each <8 KB, viewBox 256×256, no scripts/URLs) plus `matt_default.png`. They are **vector placeholders**, not final art, replaceable through each character's `portraits.default` reference.

**Battlefield portrait integration (2 files only):** `storyMatchLauncher.ts` adds optional `opponentPortraitUrl` to `StoryMatchContext` (via `resolveCharacterPortrait`); `BattlefieldScreen.tsx` `resolveStoryOpponentDisplay()` (optional `registry` param) overrides opponent `portraitUrl`/`department`/`avatarGradient` **only** when `storyPresentation.isStoryMatch`; `StoryFinishPortrait` resets on `src` change. PLAY mode is isolated.

**Tests:** New `src/ui/archive/tests/story_narrative_reboot.test.ts` (4 tests; registered in `package.json` `test` and `test:story`). Seven existing Story test files had narrative strings/character count (27→19) updated; no structural assertions were loosened. `npm test` after the reboot: **233 tests / 40 suites, 0 failures** (OBSERVED earlier today and again at 15:16 OBSERVED-NOW).

**Browser verification (DONE-BY-AUTHOR, isolated `127.0.0.1:4173`, daemon stopped afterwards):** sign-in, Hub (act tabs, Stage 1, encounter cards), briefing modal, live Story Battlefield opponent portrait (First-Year Student SVG), PLAY-mode isolation; 0 console errors; 0 HTTP ≥400 on checked requests. **Not browser-verified live:** Stage 5 and Stage 7 briefings/battles (browser sandbox blocked localStorage seeding); those were covered by headless tests only.

**Outstanding story issues:** no human playtest of the full 24-encounter script/pacing has been recorded; placeholder avatars; Stage 5/7 not live-browser-verified; none-of-this-is-user-playtest-approved. UNKNOWN whether the user has playtested.

---

## 10. Story Mode UX 2.0 Artwork and Google Flow Status

**Approved direction:** **Direction D — Hybrid, PREMIUM** ambition: Interactive Booking Centre/Command Desk + cinematic Semester Journey + cinematic episodic encounter cards + living environment/characters. The user especially likes the "premium storybook / cinematic episodic" look. **IMPLEMENTATION: NOT AUTHORIZED.**

**Art requirements:** original cohesive 2D illustration; painterly premium storybook/fantasy-TCG look; believable Humber/HAMS college setting (**no medieval castle**); no internet/stock images; no embedded readable text (negative space for UI text); concept art stays separate from production assets; existing portraits/approved art not replaced without explicit approval; future UI must use lightweight 2D art + CSS transitions (no WebGL/3D for this feature); campaign structure (3/8/24) must be preserved.

**Deliverables (all OBSERVED-NOW on disk in `design_assets/story_mode_ux2_concepts/`):**

| File | Dimensions (measured earlier today via `sips`) | Notes |
|---|---|---|
| `00_contact_sheet_gallery.png` | 2400×1540 PNG | Composited by Swift/CoreGraphics; refreshed after revisions |
| `01_master_style_board.jpg` | 1376×768 | Master style reference (Artwork 1) |
| `02_the_booking_centre_16x9.jpg` | 1376×768 | Story Home environment |
| `03_encounter_card_equipment_emergency.jpg` | 896×1200 | Standard encounter card, blank plaques |
| `04_boss_encounter_eva.jpg` | 1376×768 | **Approved; revised** to dark hair + black turtleneck (do not alter) |
| `05_semester_journey_map.jpg` | 1376×768 | 8-zone isometric campus diorama |
| `06_character_portrait_style_sheet.png` | 1520×1540 PNG | 14 characters in 2 rows; composited from 2 plates + Flow revisions |
| `originals_archive/` | — | `00_contact_sheet_gallery_pre_flow.png`, `06_character_portrait_style_sheet_pre_flow.png`, `06b_portraits_row2_original.jpg` (pre-Flow originals) |
| `revisions/` | each 768×1376 JPEG | `vicky_kao_revised_flow.jpg`, `eva_portrait_revised_flow.jpg`, `jeff_winch_revised_flow.jpg` (Nano Banana 2.1 via Google Flow) |

Gallery artifact (outside workspace): `/Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/STORY_MODE_UX2_CONCEPT_ART_GALLERY.md` plus copies in `…/story_ux2_concepts/`.

**Generation history:** Artworks 1–6 generated sequentially with the built-in `image-generator` (Nano Banana 2 = `gemini-3.1-flash-image`), each referencing Artwork 1. An earlier attempt failed with an upstream HTTP 503 capacity error (a read-only audit confirmed this was capacity, not configuration). Mid-refinement a later call hit HTTP 429 quota exhaustion (reset ~2h14m); that is why the three portrait edits were moved to Google Flow. The **Security Guard** portrait was changed to a "mall cop" look (navy cloth cap, grey polo, windbreaker) by compositing a regenerated Slot 4 onto the original Row 1 plate (`booking_wars_portraits_row1_7_v2_…`/`v3_…` in the brain dir). **Approved and not to be altered: Eva boss artwork and the Security Guard portrait.**

**Google Flow status (DONE-BY-AUTHOR):**
- URL `https://flow.google.com` (redirect from `labs.google/fx/tools/flow`); signed in by the user manually; PRO account; reported 1,050 credits (no deduction visible after the three runs); models offered: Nano Banana Pro, Nano Banana 2 Lite, **Nano Banana 2.1 (default)**; aspect ratios 16:9/4:3/1:1/3:4/9:16; outputs ×1–×4.
- Browser limits: `accounts.google.com` is protected (agent cannot sign in); **automated file upload was blocked on `flow.google.com`** (security guard) so the **user uploaded the 3 reference files manually**; agent-side downloads work (`Open image in editor → Download media → 1K Original size`); "Confirm before generating: Always" applied only to video in practice (no image confirmation dialog appeared); no CAPTCHA appeared.
- **The three targeted revisions are COMPLETE** (Nano Banana 2.1 only, `9:16`, ×1; Pro not used):
  - **Vicky Kao:** early-30s Asian woman, long black hair, tattoos (neck/collarbone/forearm), small nose ring, crimson/charcoal blazer.
  - **Eva:** dark hair, minimalist black turtleneck, earpiece, friendly overwhelmed smile, matching the approved boss art.
  - **Jeff Winch:** dark tousled hair, thin wire-frame glasses, artistic charcoal jacket over dark open shirt.
  - Composited into Row 2 slots 3, 6, 7 of the portrait sheet; other portraits unchanged. **Visual approval by the user is still pending.**
- Known minor visual notes: Eva's Flow portrait has a soft blurred background hint unlike the plain slate backdrops; `Senior Work-Study`/`Thesis Student` share similar hair/fatigue cues; Journey map merges Stage 1 and 2 into one room and Stage 8 is an exterior hall; standard card is 3:4 while boss is 16:9.
- The Flow browser subagent `d002ce64-7cc7-40d0-a1de-1d631cf75314` and its authenticated tab may still be open; they are not durable across accounts.

---

## 11. Battlefield Animation Phases 0–3 (USER-REPORTED; files/backups/tests partly OBSERVED-NOW)

### 11.1 Phase 0 + Phase 1 — COMPLETE (Attack Choreography, AI Pacing & Authoritative Combat Deltas)
Backups (both exist, OBSERVED-NOW): `/tmp/booking_wars_phase1_pre_backup_20261202_1417` (258 files), `/tmp/booking_wars_phase1_post_backup_20261202_1433` (261 files).
Files: `src/ui/animation/combatTiming.ts` (9.8 KB, 14:25), `src/ui/animation/combatPresentation.ts` (13.3 KB, 14:26), `src/ui/screens/BattlefieldScreen.tsx`, `src/ui/components/BoardMinionTile.tsx` (14:19), `src/index.css`, test `src/ui/archive/tests/phase1_attack_choreography_and_pacing.test.ts`.
Reported behaviour: 5-stage AI and 4-stage player attack choreography; authoritative combat deltas from engine state; AI action serialization; attack-timer cancellation; combat-speed integration; reduced-motion support; target telegraphing; correct shield/damage-mitigation feedback; outer-slot-safe defeat detection.
Reported verification: 233/233 full tests, 0 TS errors, build OK, independent QA PASS. **OBSERVED-NOW:** this file's 7/7 tests pass.

### 11.2 Phase 2 — COMPLETE (Active Policy Lifecycle, Dedicated Policy Docks & Mock Queue Cleanup)
Backups (OBSERVED-NOW): `/tmp/booking_wars_phase2_pre_backup_20261202_1442` (261 files), `/tmp/booking_wars_phase2_post_backup_20261202_1504` (265 files). **Also found:** `/tmp/booking_wars_phase2_post_backup_20261202_1450` (265 files) — an earlier post-backup not named in the user's request.
Files: `src/ui/components/ActivePolicyDock.tsx` (14:54), `BattlefieldScreen.tsx` (14:54), `src/ui/mock_controller.ts` (14:45), `src/index.css` (14:43), test `phase2_policy_lifecycle_and_queue.test.ts` (14:47).
Reported behaviour: active policies separated from pending Booking Queue tickets; player/opponent Active Policy Docks; enactment/repeal animations; state-transition guards; reduced-motion; mock-controller expired-ticket cleanup; 2D/3D preserved; layout overlap fix; card-inspector interaction.
Reported verification: Phase 2 6/6, Phase 1 7/7, existing animation tests 28/28, full 233/233, tsc, build, live browser, QA PASS. **OBSERVED-NOW:** Phase 2 6/6 pass.

### 11.3 Discrepancy to note
The Phase 2 post-backup (`…_1504`, 14:54 `BattlefieldScreen.tsx`) is older than concurrent edits visible at 14:50–14:52 in engine/test files (see Section 12). Backups therefore may not reflect the current engine state exactly; do not assume restoring a Phase backup restores the current engine.

### 11.4 `npm test` does not run the Phase 1/2 tests
**OBSERVED-NOW:** `package.json`'s registered `test` script lists 20 files and does **not** include `phase1_…`, `phase2_…`, `imported_card_ability_presets`, or `eight_new_abilities`. The "233/233" figure reported by the animation conversations equals the current `npm test` count (233), so their claimed "full suite" most likely means the registered suite *plus* separate file runs, or the same count coincidence — **UNKNOWN**. Running those 4 files separately today: 7+6+6+12 = **31 pass, 0 fail**.

### 11.5 Phase 3 — NOT AUTHORIZED
Original scope (spell presentation, ability-trigger presentation, equipment attachment animations, distinct VFX families, clearer buff/heal/shield/debuff communication). Old audit findings: possible ability-attribution defect in `matchBridge.ts`; dropped simultaneous ability cues; missing outcome summaries; missing feedback for several ability outcomes; generic spell banners; equipment-attachment presentation gaps; missing equipment detach/destruction presentation.
**CRITICAL:** a concurrent session later modified `matchBridge.ts` and engine files (Section 12). **Do not implement Phase 3 from the old audit.** Required order: (1) reconcile concurrent changes, (2) fresh read-only re-audit against current code, (3) new baseline + backup, (4) explicit authorization, (5) implement Phase 3 only.

---

## 12. Concurrent "#10 Check the Schedule" Workstream (separate; do not conflate)

**Reported modified files (USER-REPORTED), with current mtimes (OBSERVED-NOW):**

| File | mtime (Dec 2) |
|---|---|
| `src/engine/abilities.ts` | 14:50 |
| `src/engine/actions.ts` | 14:50 |
| `src/engine/combat.ts` | 14:50 |
| `src/engine/state.ts` | 14:40 |
| `src/engine/turn_manager.ts` | 14:40 |
| `src/ui/archive/aiOpponent.ts` | 14:44 |
| `src/ui/archive/matchBridge.ts` | 14:44 |
| `src/ui/types.ts` | 14:44 |
| `src/ui/components/DeckChoiceModal.tsx` | 14:44 |
| `src/ui/screens/BattlefieldScreen.tsx` | 14:54 (also touched by Phase 2; contains the DeckChoiceModal hook near line 3052) |
| `src/engine/tests/eight_new_abilities.test.ts` | 14:52 (additional file, not in the user's list) |

**What current code shows (OBSERVED-NOW):** `abilities.ts` defines "Check the Schedule" (line ~674) with a handler (line ~2658: look at top 2 deck cards, pick 1 to hand, other to bottom); `matchBridge.ts` (lines ~1166–1184) builds a pending-decision view titled/sourceCardName "Check the Schedule"; `DeckChoiceModal.tsx` is a new modal (aria-label "Check the Schedule"); `BattlefieldScreen.tsx` renders it ("Pending Deck Card Selection Modal (#10 Check the Schedule)"). `src/engine/tests/eight_new_abilities.test.ts` covers **"8 New Tactical Expansion Abilities"**: #1 Double-Booked Rush (Trample), #2 Cable Whip (Cleave), #4 Deadline Crunch, #5 Coffee Run (Lifesteal), #7 Stand-In Crew (token), #10 Check the Schedule (DECK_CARD_SELECTION + UI modal), #11 Overtime Draw, #15 Gear Requisition, plus imported-card preset catalog/dropdown integration. **12/12 tests pass (OBSERVED-NOW).** Includes a "QA Regression" test, suggesting a QA pass occurred in some conversation (UNKNOWN which).
**Backups exist:** `/tmp/booking_wars_8abilities_pre_backup_20261202`, `/tmp/booking_wars_8abilities_post_backup_20261202`.
**UNKNOWN:** originating conversation, the full list of its owned files, whether implementation/QA are formally complete, whether more ability numbers are queued, and its authorization state. **Requires input from the originating conversation.** Do not revert, overwrite, refactor, or "clean up" these files.
**Overlap with Phase 3:** `matchBridge.ts`, `BattlefieldScreen.tsx`, `types.ts`, `abilities.ts` (ability presentation and attribution) — serialize any future work; ownership must be assigned before editing.

---

## 13. Card Collection and Ability Presets

**Official Set 1:** 26 cards `bw-s1-001..026` in `src/ui/officialSet1.ts` (PROTECTED). 21 active abilities per the preset workstream.
**Ability presets (USER-REPORTED complete; verified partially OBSERVED-NOW):** 21/21 active Official Set 1 abilities covered; **33 unique presets**; three additions — `ABILITY_FADER_CORRODER`, `ABILITY_EXECUTIVE_EXEMPTION`, `ABILITY_STRICT_AUDIT` (all three keys present in `src/engine/abilities.ts` at lines ~477/488/524). Files: `src/engine/abilities.ts`, `src/ui/archive/tests/imported_card_ability_presets.test.ts` (15.5 KB, 6/6 pass). Reported verification: focused 6/6; broader **186/186 across 31 suites**; tsc + build pass; live browser verified; independent QA PASS. Backups exist: `/tmp/booking_wars_ability_presets_pre_backup_20261202` (254 files), `…post_backup_20261202` (256 files).
**Known non-blocking observations (do not reopen without reason):** Boss Dirt / `ABILITY_EXPOSÉ_REPORT` hidden-information behaviour; legacy "Shift Help" naming collision; Gaffer Tape Patch duplicate healing names; Strict Audit Checklist behaviour on non-policy cards.
**Other collection facts (from old HANDOFF.md/docs):** imported-card creation uses the Card Archive (`CardArchiveScreen`, `ImportModal`, `CreatePlayableCardModal`, `storage.ts` IndexedDB v2, `playable_definitions`); card art editing supports pan/zoom (`ArtworkPositionEditorModal`, `artworkPositioning.ts`); hover info overlays exist (`CardInspectorModal`, `CardView`); Deck Builder (`DeckBuilderScreen`) and AI deck construction (`aiDeckBuilder.ts`, test `ai_deck_construction.test.ts`) exist; 30-card decks and dynamic 5–10 battlefield slots are established requirements (details in older root docs; **not re-audited**).

---

## 14. Historical Decisions and Superseded Proposals

| Decision / document | Status | Notes |
|---|---|---|
| Arena Opening Menu: Concept A "Grand Booking Arena" as title visual; dedicated `HowToPlayModal`; translucent `TopNavigation` on MAIN_MENU; Golden Clap Slate counter artifact; "LATE RETURNS = EXILE" plaque | APPROVED (design record 2026-11-25) | Record states implementation NOT authorized at that date; later `m2–m5` backups and existing `MainMenuScreen`/`ArenaCommandMenu` suggest implementation, but status **UNKNOWN** to this author |
| Old `FUTURE_UX_ADMIN_AND_MAIN_MENU_ROADMAP.md` §2 (UX-00 menu concepts, Demo-removal, Archive-tab relocation) | **SUPERSEDED** by the Arena approval record |
| `THEME_AND_TERMINOLOGY_SYSTEM.md` (Efficiency/Stamina/Influence/Gear/Incident) | **SUPERSEDED** for display by the approved terminology (Section 2); Influence was removed in Stage 4C |
| Old Story act titles "The Lockdown / The Fracture / The Reckoning"; characters like Intake Clerk Bram, Form 0, First Registrar, Director Hex | **SUPERSEDED** by the 2026-12-02 narrative reboot; legacy IDs remain |
| Old HANDOFF.md "Campaign 1 characters use monogram fallbacks" | **SUPERSEDED** (placeholder SVG portraits + Matt PNG exist) |
| Old HANDOFF.md `npm test` = 180 tests/27 suites; `test:story` = 56 tests/11 suites | **SUPERSEDED** (now 233/40 for `npm test`) |
| Old HANDOFF.md "Vite dev server not currently running" | Time-dependent; at this writing task-32471 was running |
| Playable Card Frame Redesign Proposal (`BOOKING_WARS_PLAYABLE_CARD_FRAME_REDESIGN_PROPOSAL.md`, Nov 24) | PROPOSED/historical — status UNKNOWN |
| Stage 9 documents (Official Set 1 design, imported-collection audit, 69+31 plan, rare-card schema repair, etc.) | Historical; consult individually; some later implemented (Official Set 1 exists) |
| Priority track "Card Archive Partition Mismatch" (Nov 30, below) | Last known status only — see Section 15 |

**Old-handoff conflict resolution:** `HANDOFF.md` (Nov 30) pre-dates the Story Stage 6 work, the narrative reboot, all of Dec 2's work, and says Story characters use monograms. Where it conflicts with this document, **this document and the filesystem win** for Story/test counts; its **Card Archive forensic section is still the only record** of that issue and is preserved below.

**Preserved from old HANDOFF.md §4 (Card Archive partition mismatch, 2026-11-30):** Forensic verdict "STORAGE / ORIGIN MISMATCH" — no deletion by application code. Antigravity's browser partition switched from `hub-browser-8ede896c` (Nov 13–Nov 30 09:56) to a new empty `hub-browser-d6602d77`, so `http://localhost:3000/` showed 26 Official cards and "Card Archive Locked" while the original imported scans/playable definitions remain in `hub-browser-8ede896c` and in a verified read-only backup at `/tmp/booking_wars_card_archive_preservation_20261130_manual/` (also `/tmp/booking_wars_active_partition_backup_20261130_154950` exists). Constraints: do **not** modify either partition or the read-only backup without explicit authorization; `hub-browser-d6602d77` also holds `booking_wars_story_progress_v1`. Recommended-but-unauthorized plan: export a canonical archive bundle from an isolated clone of `hub-browser-8ede896c` and import into the new partition without overwriting Story progress. **Current status unknown** — confirm with the user whether this was resolved.

---

## 15. Current Known Issues and Technical Debt

1. **132 failing tests in unregistered legacy files (NEW, OBSERVED-NOW).** `node --import tsx --test "src/**/*.test.ts"` → 1444 tests, 438 suites, **1312 pass / 132 fail** (exit 1). 135 test files exist; only 20 are in `npm test`. Failures concentrate in e.g. `stage4c_2c_expansion.test.ts` (24), `stage3e.test.ts` (12), `stage4c_2d_ai_deck.test.ts` (11), `stage9_unique_designation_and_conflict.test.ts` (9), `gameplay_stability_remediation.test.ts` (7), `stage4c_ai.test.ts`, `stage4b_remediation.test.ts`, `stage3_extended_gameplay_regression.test.ts` (5 each), plus engine tests `stage7_gate5_approved_cards`, `gate2_corrective_abilities`, `gameplay_audit_repairs`, `fresh_match_card_matrix`. A sampled failure (`stage3e.test.ts`) shows plain assertion failures (`false !== true`) in "fresh match initialises…" tests. **Root cause UNKNOWN** — may be stale legacy expectations, may be regressions from recent engine/bridge/AI changes (including the concurrent #10 work). **Not triaged; do not assume pre-existing.** Output saved at `/tmp/handoff_all_tests.txt` (may vanish).
2. **Test registration gap:** Phase 1, Phase 2, ability-presets and eight-abilities tests are not run by `npm test` (Section 11.4).
3. **Department type vs approved department terminology mismatch** (Section 2).
4. **Concurrent ability-attribution defect** reported in `matchBridge.ts` (Phase 3 audit) — status UNKNOWN after concurrent changes.
5. **Story:** Stage 5/7 live battles not browser-verified; avatars are placeholders; no user playtest recorded.
6. **Ability preset observations** (Section 13).
7. **Browser tooling limits:** agent cannot sign into Google, cannot upload files on `flow.google.com`, cannot seed `localStorage` in the webview, may mis-handle `no_own_hit_point` icon clicks (use `{force:true}`).
8. **Model quota:** conversation model "Gemini 4 Neon (High)" reported 0% quota (resets 2026-12-02T23:42:48Z); image generation had HTTP 429 earlier (resets passed since).
9. **`npm run build` was not re-run for this handoff** (it writes `dist/`); last build today passed after the Story reboot (~11:02). A `dist/` directory exists.
10. `HANDOFF.md` (old) is stale in places (Section 14).

---

## 16. File Ownership and Concurrent Editing Risks

| Area | Owner (last known) | Risk |
|---|---|---|
| `src/ui/story/campaigns/fall-of-the-booking-centre/campaign.ts`, `public/assets/story/*`, `storyMatchLauncher.ts`, Story tests, `story_narrative_reboot.test.ts` | Story/UX conversation (`c1f08d11…`) | Narrative IDs locked by many tests |
| `BattlefieldScreen.tsx` (~213 KB) | **Shared:** Story portrait wiring (this conversation), Phase 1/2 animation, #10 DeckChoiceModal hook | **High** — three workstreams touched it today |
| `matchBridge.ts`, `types.ts`, `aiOpponent.ts` | #10 workstream (modified 14:44); Phase 3 audit target | **High** |
| `src/engine/abilities.ts` | Ability presets + #10 | **High** (both edited today) |
| `actions.ts`, `combat.ts`, `state.ts`, `turn_manager.ts` | #10 workstream | Medium |
| `animation/*`, `ActivePolicyDock.tsx`, `BoardMinionTile.tsx`, `mock_controller.ts`, `index.css` | Animation conversation | Medium (`index.css` shared) |
| `package.json` | Shared (`scripts.test` extended by Post-6D and Story reboot) | Any new test registration touches it |
| `design_assets/story_mode_ux2_concepts/**` | Story/UX conversation | Low |
Rule: no new implementation may start until an owner per file is declared; shared interface files are serialized.

---

## 17. Backups and Recovery Information

Checked 2026-12-02 ~15:16 (OBSERVED-NOW). **`/tmp` is volatile** — see transfer procedure below.

| Path | Exists | Files | Contents |
|---|---|---|---|
| `/tmp/booking_wars_phase1_pre_backup_20261202_1417` | YES | 258 | Pre-Phase-1 snapshot |
| `/tmp/booking_wars_phase1_post_backup_20261202_1433` | YES | 261 | Post-Phase-1 |
| `/tmp/booking_wars_phase2_pre_backup_20261202_1442` | YES | 261 | Pre-Phase-2 |
| `/tmp/booking_wars_phase2_post_backup_20261202_1504` | YES | 265 | Post-Phase-2 |
| `/tmp/booking_wars_phase2_post_backup_20261202_1450` | YES (not in request) | 265 | Earlier Phase 2 post-backup |
| `/tmp/booking_wars_story_reboot_prework_20261202` | YES | 98 | Pre-reboot: `campaign.ts`, `storyMatchLauncher.ts`, `BattlefieldScreen.tsx`, `public/assets/story`, tests, `package.json` |
| `/tmp/booking_wars_story_reboot_postwork_20261202` | YES | 118 | Post-reboot (same set + new SVGs/test) |
| `/tmp/booking_wars_campaign_verbatim_skeleton.json` | YES | 1 | Pre-reboot structural dump (IDs/decks/rewards) |
| `/tmp/booking_wars_ability_presets_pre_backup_20261202` | YES | 254 | Pre-preset snapshot |
| `/tmp/booking_wars_ability_presets_post_backup_20261202` | YES | 256 | Post-preset |
| `/tmp/booking_wars_8abilities_pre_backup_20261202` / `…post_backup_20261202` | YES | — | #10/8-abilities workstream (not in request) |
| `/tmp/booking_wars_post6d_prework_20261201`, `…postwork_20261201` | YES (re-checked 15:21) | — | Post-6D polish |
| `/tmp/booking_wars_card_archive_preservation_20261130_manual/` | YES (listed) | — | Verified read-only IndexedDB/LocalStorage preservation of partition `hub-browser-8ede896c` + Chrome fallback; manifests under `verification/` |
| `/tmp/booking_wars_active_partition_backup_20261130_154950` | YES (listed) | — | Another partition backup — contents not inspected |
| ~110 other `/tmp/booking_wars_*` directories | YES | — | Historical phase pre/post backups (AP, DS, gate, phase3a–3c, audio, overnight, M2–M5, etc.) |
| `/tmp/handoff_*.txt` | YES | — | Raw logs from this handoff's test runs (tsc, npm test, glob run) |

**No requested backup is missing.** Nothing was deleted or overwritten.

**Recommended persistent transfer procedure (user action; do not delete anything):**
1. Quit dev servers. In Terminal: `mkdir -p ~/Documents/BookingWars_Transfer_20261202`.
2. Copy the repo **without** `node_modules` and `dist`: `rsync -a --exclude node_modules --exclude dist /Users/stevensm/antigravity/Booking-Wars/ ~/Documents/BookingWars_Transfer_20261202/Booking-Wars/` (the repo includes large card scan assets under `public/`).
3. Copy backups: `rsync -a /tmp/booking_wars_* ~/Documents/BookingWars_Transfer_20261202/tmp_backups/` (large; the card-archive preservation folder is ~1.6 GB).
4. Copy the conversation reports/artifacts folder: `rsync -a /Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/ ~/Documents/BookingWars_Transfer_20261202/antigravity_brain_c1f08d11/` (contains Story reports and concept-art gallery; exclude nothing).
5. **Browser data:** card scans/playable definitions live in the Antigravity browser profile (IndexedDB, partition `hub-browser-8ede896c` per old HANDOFF.md) — export via the app's Card Archive tools or rely on the preserved `/tmp/…card_archive_preservation…` copy. localStorage (Story progress, saved decks) is also browser-profile-bound and will **not** follow the repo to a new machine/account.
6. `npm install` on the new machine (no dependency changes), then run Section 18 commands to re-baseline.
7. Do **not** copy `.env` into shared/synced locations unless necessary; never paste its values into chat/docs.

---

## 18. Test and QA Baselines

**Historical evidence (reported by other conversations; unverified here):**
- Animation Phases 1–2: 233/233 full tests, 40 suites, tsc 0 errors, build OK, QA PASS; Phase 2 6/6, Phase 1 7/7, animation 28/28.
- Ability presets: focused 6/6; broader 186/186 across 31 suites; tsc + build pass; QA PASS.
- Story reboot (this conversation): 233 tests / 40 suites, tsc 0, build OK, independent QA PASS (all 5 gates).
- Old HANDOFF.md (Nov 30): `npm test` 180/27 suites; `test:story` 56/11.

**Current verification (OBSERVED-NOW, 2026-12-02 15:16–15:18; no data mutated; build not run):**

| Check | Result |
|---|---|
| `npx tsc --noEmit` | exit 0 (no errors) |
| `npm test` (20 registered files) | **233 tests, 40 suites, 233 pass, 0 fail** |
| Phase 1 test file alone | 7/7 |
| Phase 2 test file alone | 6/6 |
| `imported_card_ability_presets.test.ts` alone | 6/6 |
| `eight_new_abilities.test.ts` alone | 12/12 |
| Those four files together | 31/31 (4 suites) |
| **All `src/**/*.test.ts` (135 files)** | **1444 tests / 438 suites: 1312 pass, 132 FAIL** (exit 1) — see Section 15 #1 |
| `matt_default.png` SHA-256 | `9615079e…8a340` (matches original) |
| `public/assets/story` file count | 19 |
| `npm run build` | not re-run now (last pass ~11:02 today) |
| Live browser | not re-run now |

Re-baseline commands for a new environment: `npx tsc --noEmit`; `npm test`; `node --import tsx --test src/ui/archive/tests/phase1_attack_choreography_and_pacing.test.ts src/ui/archive/tests/phase2_policy_lifecycle_and_queue.test.ts src/ui/archive/tests/imported_card_ability_presets.test.ts src/engine/tests/eight_new_abilities.test.ts`; `npm run build`.

---

## 19. CONVERSATION KNOWLEDGE STILL TO BE IMPORTED

**What this author can access:** only its own conversation (`c1f08d11-f933-451b-ae00-5c88ad14d326`, including a summary of earlier turns, the Story/UX work, and ~245 subagent sessions it launched), the workspace files, `/tmp` backups, and the artifact reports on disk. It **cannot** read other Antigravity conversations or any ChatGPT conversations. Nothing below is claimed as reviewed.

**Known missing conversations / sources** (copy and fill one block per conversation):

1. Battlefield Animation Upgrade (Phases 0–3 audit, Phase 1, Phase 2 sessions)
2. Imported Card Ability Preset Expansion
3. "8 New Tactical Expansion Abilities" / #10 Check the Schedule (owner conversation — highest priority)
4. Card Archive partition mismatch recovery (post Nov 30)
5. Main Menu / Arena Opening Menu M1–M5 implementation and QA
6. Official Set 1 / imported-collection curation (Stage 9) and Collection/Deck Builder (DS1/DS2) conversations
7. Earlier ChatGPT strategy conversations (design direction, prompts, phase approvals)
8. Any conversation that changed `types.ts`, `matchBridge.ts`, `aiOpponent.ts` on 2026-12-02 ~14:40–14:54

**Template (one per conversation):**
```
Conversation title / identifier:
Workstream:
Original user objective:
Decisions and approvals (with dates):
Work completed:
Files changed (exact paths; mark protected/shared):
Tests and verification results (exact counts, commands, dates):
Outstanding issues:
Current status (APPROVED / IMPLEMENTED / VERIFIED / PROPOSED / SUPERSEDED / NOT AUTHORIZED / UNKNOWN):
Next authorized task (or "none"):
Restrictions / instructions given by the user:
Backups created (paths):
```
**Specific questions only those conversations can answer:** Who owns #10 and is it QA-complete? Which ability numbers beyond the 8 listed are planned? Did the Phase 1/2 conversations run tests beyond `npm test`? Why 132 legacy tests fail and were any ever passing recently? Was Card Archive recovery performed? What is the Arena Menu implementation state?

**This handoff must not be treated as fully comprehensive until these are imported.**

---

## 20. Incoming AI — First-Session Instructions

Read, in order: (1) this file; (2) `HANDOFF.md` (old, historical); (3) `AGENTS.md`; (4) `MULTI_AGENT_ENGINEERING_PROTOCOL.md`; (5) `BOOKING_WARS_ARENA_OPENING_MENU_DESIGN_APPROVAL.md`; (6) `BOOKING_WARS_POST_STAGE_6D_POLISH_REPORT.md` and `BOOKING_WARS_STAGE_6D_B_COMPLETION_REPORT.md` (in the brain dir `/Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/` or the transferred copy); (7) `STORY_MODE_UX2_CONCEPT_ART_GALLERY.md` (same folder).

**Do NOT start coding.** Your first response must:
1. Confirm you read the above.
2. Summarize the current project state (Sections 1, 3).
3. List incomplete workstreams (Section 7) and the conversation-history gaps (Section 19).
4. Name concurrent-ownership risks (Section 16).
5. State what is authorized (**nothing new**) and what is not (Section 8).
6. Recommend **one** safe next action.

Do not assume previous approvals authorize a new phase. Ask the user **one question at a time**. Never use Git. Back up to `/tmp/` before any authorized change. Never print secrets.

---

## 21. Immediate Next Actions

Recommended order (all require the user's go-ahead before any change):
1. **User:** review `design_assets/story_mode_ux2_concepts/00_contact_sheet_gallery.png` and the three revised portraits; approve, request tweaks, or reject. (Nothing else in Story UX 2.0 can proceed until then.)
2. **User:** copy repo + backups + brain folder to persistent storage (Section 17); fill in Section 19 templates from the other conversations.
3. **Read-only:** triage the 132 failing legacy tests (classify as stale vs. regression; check whether they regressed after the 14:40–14:54 engine changes by running them against the Phase 1 pre-backup). Output a report only.
4. **Read-only:** identify the owner and status of the #10 / "8 new abilities" workstream.
5. **Read-only:** fresh Phase 3 reconciliation audit (Section 11.5).
6. Optionally (authorized): register the four unregistered test files in `package.json` `scripts.test` (touches a shared file).
7. Only after 1–5: authorize either Story UX 2.0 implementation planning or Phase 3.

---

### Appendix A — Claims that could not be independently verified by this author
- All details of Phase 1/2 behaviour, QA verdicts and credit/time statements (only files, mtimes, backups, and test pass counts were checked).
- Ability preset behaviour claims, the 186/186 broader run, live-browser verification of presets/animations.
- The identity/purpose of the #10 workstream beyond what code and the test header show.
- The mapping of `Department` identifiers to the approved department names.
- Whether the user has playtested Story Mode.
- Whether Card Archive recovery was ever performed.
- The contents of `.env` (deliberately not read).

### Appendix B — Documents created/touched by this author today (all non-production)
`/Users/stevensm/antigravity/Booking-Wars/HANDOFF_2026-12-02_MASTER.md` (this file); concept art under `design_assets/story_mode_ux2_concepts/`; Story reboot files listed in Section 9; scratch scripts in `/Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/scratch/` (`gen_story_svgs.mjs`, `build_ux2_gallery.swift`).

*End of handoff.*
