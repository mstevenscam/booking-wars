# HANDOFF — BOOKING WARS (updated 2026-11-30 15:08 EST)

Source: verified directly against workspace state, test outputs (`180/180` pass, `56/56` Story pass), TypeScript (`0` errors), Vite build, Stage 3B.3 QA reports, Stage 3C Read-Only Readiness Report, and Stage 1 Card Archive Preservation SHA-256 verification.

## 1. Project Goal & Stack

- **Product:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE — single-player digital CCG (Humber College production-studio setting + fantasy arena comedy). Workspace: `/Users/stevensm/antigravity/Booking-Wars`. No Git/GitHub use (project rule).
- **Stack (`package.json`):** ESM (`"type":"module"`), React 19, Vite 8, TypeScript, Tailwind 4 (`@tailwindcss/vite`), `three` + `@react-three/fiber` + `@react-three/drei` (battlefield 3D only), `lucide-react`, `motion`, `express`, `@google/genai`, `fake-indexeddb` (tests).
- **Scripts (`package.json`):**
  - `npm run dev` (Vite port 3000 — **Note:** earlier Vite dev server daemon stopped during server restart and is not currently running)
  - `npm run build` (`vite build`)
  - `npm run lint` (`npx tsc --noEmit`)
  - `npm run test:story` — executes all 8 Story Mode test files (Stages 1 through 3B.3; `56` tests across `11` suites) with zero duplicate runs.
  - `npm test` — executes archive + engine tests plus all 8 Story Mode test files (`180` tests across `27` suites) with zero duplicate runs.
  - `test:archive`, `test:engine`
- **Persistence:** localStorage keys `booking_wars_saved_decks_v1` (+`_recovery_v1`), `booking_wars_client_settings_v1`, `booking_wars_story_progress_v1`, `booking_wars_story_progress_recovery_v1`, `booking_wars_playable_cards_v1`; IndexedDB `BookingWarsArchiveDB` (`archive_records`, `archive_binaries`, `derived_thumbnails`, `playable_definitions`).

## 2. Directory & File Map

- `AGENTS.md`, `MULTI_AGENT_ENGINEERING_PROTOCOL.md` — mandatory project rules (read first before any task).
- `src/engine/` — pure TS game engine (PROTECTED). `src/engine/booking_queue.ts` — Booking Queue rules (PROTECTED).
- `src/App.tsx` — top-level shell & Story Mode session coordinator:
  - Exports testable Story orchestration & navigation safety helpers (`shouldShowAppStoryPersistenceWarning`, `runStoryLaunchFlow`, `resolveContinueStoryTarget`, `executeExitStoryBattleFlow`, `executeRetryStoryFlow`, `isActiveUnfinishedStorySession`, `canExecuteResetDemo`, `resolveTopNavScreenSelection`).
  - Tracks `activeStorySession`, `lastStoryOutcome`, `storyPersistenceWarning`, `pendingStoryBriefing`, `pendingStoryNavScreen`, and `storyDeckBuilderReturnTarget`.
  - Guards `TopNavigation` screen switches & `Reset Demo` during active unfinished Story matches; restores exact Story briefing when returning from Deck Builder.
- `src/ui/screens/`:
  - `MainMenuScreen.tsx` — mounts `ArenaCommandMenu` with `onOpenStoryMode`.
  - `StoryModeScreen.tsx` — 2D campaign browser (`Act I — The Lockdown`, `Act II — The Fracture`, `Act III — The Reckoning`), 8 stages, 24 encounters, `StoryCharacterPortrait` (`<img>` + `onError` monogram fallback), Campaign Badges shelf (`0–8 / 8` from `unlockedRewardIds` + stage reward preview chips), `CAMPAIGN_COMPLETED` trophy banner, non-blocking `!isPersistentStore()` session-only storage warning, deck preference save-failure warning, accurate `formatStoryRecoveryMessage()`, ARIA progressbar + `tablist`/`tabpanel` keyboard navigation (`ArrowLeft`/`ArrowRight`/`Home`/`End`), Encounter Briefing modal (`EncounterBriefingModal`), read-only HYBRID deck picker, and Deck Builder return handoff.
  - `BattlefieldScreen.tsx` (Queue/HUD/layout PROTECTED) — includes `resolveStoryFinishPresentation`, `formatStoryRewardDisplay`, `resolveStoryAbandonUiState`, `resolveStoryOpponentDisplay` (presentation-only opponent nameplate override + compact `STORY · S{n} · {title}` badge), `Story Victory` / `Story Defeat` modals, `Continue Story` / `Retry Encounter` / `Return to Story Mode` actions, and focus-trapped / `Escape`-enabled `story-abandon-confirm-modal`.
  - `DeckBuilderScreen.tsx` — accepts optional `storyReturnLabel` + `onReturnToStoryBriefing` header action shown only when entered from a Story encounter briefing.
  - `CardCollectionScreen.tsx`, `CardArchiveScreen.tsx`, `SettingsScreen.tsx`, `CommandCenterScreen.tsx`.
- `src/ui/components/`: `QueueConveyor.tsx` (PROTECTED), `TopNavigation.tsx` (`STORY_MODE` tab + optional `isStoryMatchActive` hiding `Reset Demo` mid-Story-battle), `arena/ArenaCommandMenu.tsx`, `arena/BookingArenaBackdrop.tsx`, `ui/ArenaModal.tsx` (exports `attachArenaModalFocusManager`), `ArenaPanel.tsx`, `ArenaButton.tsx`, `ArchivePasswordGate.tsx` (access code `8044` in memory).
- `src/ui/officialSet1.ts` — 26 Official Set 1 cards `bw-s1-001..026` (PROTECTED).
- `src/ui/archive/`: `matchBridge.ts` (Stage 3B.2A matchId + diagnostics hygiene), `savedDeckService.ts` (`STARTER_DECK_ID='starter_deck_av_crew'`, PROTECTED), `storage.ts` (`BookingWarsArchiveDB` `DB_VERSION = 2`), `cardBridge.ts`, `aiDeckBuilder.ts`.
- `src/ui/archive/tests/`: `story_stage1_framework.test.ts`, `story_stage2_campaign.test.ts`, `story_stage3_progression.test.ts`, `story_stage3b1_ui.test.ts`, `story_stage3b2a_bridge_launcher.test.ts`, `story_stage3b2b_session_orchestration.test.ts`, `story_stage3b2c_finish_and_flow.test.ts`, `story_stage3b3_polish_and_safety.test.ts`.
- **Story Mode framework `src/ui/story/`:** `schema.ts`, `validator.ts`, `campaignRegistry.ts`, `index.ts`, `storyAssetResolver.ts`, `storyProgressService.ts` (PROTECTED), `storyProgression.ts` (PROTECTED), `storyDeckResolver.ts` (PROTECTED), `storyMatchLauncher.ts` (Stage 3B.2A PROTECTED), `storySessionOrchestrator.ts` (Stage 3B.2B PROTECTED), `campaigns/_template/campaign.template.ts`, `campaigns/fall-of-the-booking-centre/campaign.ts` (`fall-of-the-booking-centre`, PROTECTED).
- **Artifacts Dir:** `/Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/` (`BOOKING_WARS_STORY_STAGE_3B3_IMPLEMENTATION_REPORT.md`, `BOOKING_WARS_STORY_STAGE_3C_READINESS_REPORT.md`, etc.).

## 3. Completed Work

- **Story Mode Stages 1 through 3B.3:** Complete, accepted, and QA-passed with zero engine or saved-deck mutations:
  - **Stage 3B.2A:** Collision-resistant unique `matchId`, synchronous launcher re-entrancy locking, and `FIXED_ROSTER` AI diagnostics hygiene.
  - **Stage 3B.2B:** App-level `ActiveStorySession` tracking and exactly-once victory/defeat persistence (`processStoryMatchOutcome`).
  - **Stage 3B.2C:** Story Victory/Defeat finish modals, `Continue Story` non-auto-launching briefing handoff, `Retry Encounter` snapshot fidelity, and mid-match `Abandon Story Match` flow.
  - **Stage 3B.3:** Presentation-only Story opponent identity & encounter badge on Battlefield, `TopNavigation` + `Reset Demo` protection during active Story battles, Campaign Badges showcase & stage reward chips, `!isPersistentStore()` session-only warning, Deck Builder return-to-briefing handoff, deck preference save warning & accurate recovery copy, ARIA + keyboard tabpanel + modal focus trap/Escape, `StoryCharacterPortrait` `<img>` + `onError` fallback, and full 8-file Story test parity in `package.json`.
- **Stage 3C Read-Only Readiness Assessment (`2026-11-30`):** Completed and documented in `/Users/stevensm/.gemini/antigravity/brain/c1f08d11-f933-451b-ae00-5c88ad14d326/BOOKING_WARS_STORY_STAGE_3C_READINESS_REPORT.md` (**Verdict: `READY WITH CONDITIONS`**; implementation **not yet authorized**).

## 4. Active Priority Track — Card Archive Partition Mismatch & Verified Stage 1 Preservation Backup

- **Forensic Verdict (`2026-11-30` Read-Only Investigation):** **`STORAGE / ORIGIN MISMATCH`** — zero deletion by application code.
  - At `2026-11-30 09:55–09:56`, Antigravity's browser partition switched from `hub-browser-8ede896c` (active Nov 13 – Nov 30 `09:56`) to a newly created empty partition `hub-browser-d6602d77` (`20 KB` IDB, `0` `booking_wars_playable_cards_v1` entries). In addition, `ArchivePasswordGate` (`8044`) hides `<CardArchiveScreen />` per session.
  - As a result, `http://localhost:3000/` in `hub-browser-d6602d77` shows `26 of 26` Official Set 1 cards and `Card Archive Locked`, while **all original imported card scans and playable definitions remain intact in `hub-browser-8ede896c`** (and in an offline verified preservation backup).
- **Verified Stage 1 Preservation Backup (`BACKUP COMPLETE — BOTH COPIES VERIFIED`):**
  - **Backup Root:** `/tmp/booking_wars_card_archive_preservation_20261130_manual/`
  - **Primary Antigravity Backup (read-only `dr-x------`):** `antigravity_partition_hub-browser-8ede896c/` (`19,985` files, `1,632,307,281` B):
    - `IndexedDB/http_localhost_3000.indexeddb.blob`: `245/245` files (`148,356,415 B`), `0` SHA-256 mismatches.
    - `IndexedDB/http_localhost_3000.indexeddb.leveldb`: `7/7` files (`196,440 B`), `0` SHA-256 mismatches.
    - `Local Storage/leveldb`: all `.ldb` tables (`000005`, `000128`, `000130`, `000133`, `000135`), `CURRENT`, `LOCK`, `MANIFEST-000001` have `0` SHA-256 mismatches (only 3 expected post-reopen log diffs on live source: `000134.log`, `LOG`, `LOG.old`).
  - **Secondary Chrome Fallback (read-only `dr-xr-xr-x`):** `chrome_historical_indexeddb/` (`222/222` files, `136,127,247 B` across `.blob` + `.leveldb`), `0` SHA-256 mismatches.
  - **Manifests & Verification Report:** `/tmp/booking_wars_card_archive_preservation_20261130_manual/verification/BACKUP_MANIFEST.md` and `*_sha256.json`.
- **Strict Constraints:** Do **NOT** modify `hub-browser-8ede896c`, `hub-browser-d6602d77`, the read-only `/tmp/booking_wars_card_archive_preservation_20261130_manual/` copies, or `src/` without explicit user authorization. Note `hub-browser-d6602d77` also contains `booking_wars_story_progress_v1` from Nov 30 Story testing, which must be preserved during any archive recovery.

## 5. Known Limitations & Explicit Deferrals

- `midMatchBarks`, custom stage backdrops (`resolveStageBackdrop`), custom campaign audio stingers (`resolveStoryMusicCue` / `resolveStorySfxCue`), and destructive "Reset Campaign Progress" UI remain deferred out of Stage 3B.3.
- Campaign 1 characters currently use monogram fallbacks (`portrait.src = null`).
- No external Playwright/Vitest/JSDOM packages are installed (`npm test` runs `node --import tsx --test` + `fake-indexeddb`).

## 6. Immediate Next Steps (Awaiting Explicit User Authorization)

1. **Priority 1 — Stage 2 Card Archive Recovery (Requires Authorization):** Design and execute a safe, non-destructive recovery plan using an isolated/cloned view of `hub-browser-8ede896c` (or its read-only `/tmp` backup) to export a canonical `CardArchiveScreen` / `storage.ts` JSON archive bundle and import/restore all original scans + playable variations into `hub-browser-d6602d77` **without** overwriting `booking_wars_story_progress_v1`.
2. **Priority 2 — Story Mode Stage 3C Acceptance Gate (Requires Authorization):** Author `src/ui/archive/tests/story_stage3c_campaign_acceptance.test.ts` (full 24-encounter engine-backed + orchestrator + UI soak & persistence/recovery matrix) and execute isolated browser QA on dedicated origin `http://127.0.0.1:4173/` per `BOOKING_WARS_STORY_STAGE_3C_READINESS_REPORT.md`.
