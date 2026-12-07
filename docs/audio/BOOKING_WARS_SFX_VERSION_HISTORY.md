# BOOKING WARS — SFX VERSION HISTORY

This document is the permanent project record of sound-effect architecture versions for **BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE**, preserving exact file snapshots, SHA-256 checksums, acoustic specifications, and step-by-step restoration procedures.

---

## SFX VERSION 1 — PROCEDURAL / CINEMATIC SYNTHESIS (NOVEMBER 27, 2026)

### 1. Metadata & Snapshot Location

- **Version Identifier:** `SFX VERSION 1 — PROCEDURAL / CINEMATIC SYNTHESIS (NOVEMBER 27, 2026)`
- **Original Implementation Date:** November 27, 2026
- **Snapshot Created:** November 27, 2026 (`19:03:55 EST`)
- **Snapshot Backup Directory:** `/tmp/booking_wars_sfx_v1_snapshot_20261127_190355`
- **Additional Prior Phase Backups:**
  - `/tmp/booking_wars_sfx_redesign_post_20261127_154552` (Post-Version 1 synthesis completion backup)
  - `/tmp/booking_wars_sfx_redesign_20261127_154141` (Pre-Version 1 synthesis baseline)

### 2. Preserved Files & SHA-256 Checksums

All files below were copied verbatim into `/tmp/booking_wars_sfx_v1_snapshot_20261127_190355` prior to any Version 2 Sound Library integration edits:

| Workspace Relative Path | Snapshot Path | SHA-256 Hash |
| :--- | :--- | :--- |
| `src/ui/audio/sfxSynth.ts` | `/tmp/booking_wars_sfx_v1_snapshot_20261127_190355/src/ui/audio/sfxSynth.ts` | `b6c45483427975cea2f85a7b8f6bd65daba59b8605c8480dc402dac3b879369e` |
| `src/ui/audio/audioManager.ts` | `/tmp/booking_wars_sfx_v1_snapshot_20261127_190355/src/ui/audio/audioManager.ts` | `69ded9547e2d29ead2dac9109e9d15ec32e4ae2c26dd95e35b51b643475902e6` |
| `src/ui/audio/AudioAuditionPanel.tsx` | `/tmp/booking_wars_sfx_v1_snapshot_20261127_190355/src/ui/audio/AudioAuditionPanel.tsx` | `6ba0d8ebeac8f201b37557c9eb32746767ed294dfe316c511f9a6e50fd331028` |
| `src/ui/screens/BattlefieldScreen.tsx` | `/tmp/booking_wars_sfx_v1_snapshot_20261127_190355/src/ui/screens/BattlefieldScreen.tsx` | `cab3ad6f36e979941f8f09b70b51c03b67ae09fa79ae253cbda019c01ff2b67c` |
| `src/ui/archive/tests/phase_audio_system.test.ts` | `/tmp/booking_wars_sfx_v1_snapshot_20261127_190355/src/ui/archive/tests/phase_audio_system.test.ts` | `4c0dfa438e11a4f0d299ae24337884b4a6506b66bb81569395b63051cfd8100f` |

#### Preserved Music Tracks (Byte-for-Byte Reference Checksums)

| Workspace Relative Path | SHA-256 Hash |
| :--- | :--- |
| `public/assets/audio/game_play_audio.mp3` | `b1d0236178722f2fb2aaaf370d67bfb7a788b92feaa37103bb79f31d4af1d608` |
| `public/assets/audio/half_health.mp3` | `ac27c270d7d0e8348a798f0dc6f143879c5a353dc620229a722a3a11938ed2a5` |
| `public/assets/audio/main_menu_audio.mp3` | `8d018ff944d16e776abcbe73b5f47e07231c61f7ee61d481d9bfc3f62af85af8` |
| `public/assets/audio/very_low_health.mp3` | `fbe7950b12455c4fb94c3d6e69628ca4d0af30788dcb18920eec2c038ad5b06` |

*(Note: No external SFX asset files were used in Version 1; all SFX were generated procedurally via Web Audio API in `src/ui/audio/sfxSynth.ts`.)*

---

### 3. Version 1 Sound Architecture Description

Version 1 implemented a 100% client-side procedural Web Audio synthesizer (`SfxSynth` in `src/ui/audio/sfxSynth.ts`) orchestrated by the singleton `AudioManager` (`src/ui/audio/audioManager.ts`) with a `120ms` logical-key deduplication window (`sfx:${key}`):

- **Pre-computed Noise Bank (`getNoiseBank`):** Three `0.6s` `AudioBuffer` banks generated once per `AudioContext`:
  - `white`: broadband white noise for paper/cardstock snap and sharp attack transients.
  - `warm`: 1/f-weighted pink/brown noise for air displacement, cloth whoosh, and low wooden body.
  - `debris`: sparse granular micro-impact spikes for heavy desk/gravel settle textures.
- **Spatialization (`connectWithPan`):** Optional `StereoPannerNode` clamped to `[-0.85, 0.85]` with graceful fallback to mono routing when `createStereoPanner` is unavailable.
- **Audio Bus & Master Limiter (`getMasterOutput`):**
  - `DynamicsCompressorNode` configured as a gentle protective bus limiter:
    - `threshold`: `-6 dBFS`
    - `knee`: `14 dB`
    - `ratio`: `3.5:1`
    - `attack`: `0.008 s`
    - `release`: `0.14 s`
  - Fallback directly to `ctx.destination` if `createDynamicsCompressor` is unavailable.

---

### 4. Version 1 Shift Length 1–10 Card-Landing Progression

`getShiftLandingProfile(shiftCost)` clamped `shiftCost` to integer `1..10` (`normalizeShiftLevel`), categorized tiers via `SHIFT_WEIGHT_TIER_THRESHOLDS = { LOW_MAX: 3, MEDIUM_MAX: 6 }` (`1–3` LOW, `4–6` MEDIUM, `7–10` HIGH), and scaled physical parameters continuously:

- **Shift 1–2 (`LOW`):** Light wooden contact (`woodKnockHz` `255 → 240 Hz`, `bodyDurationSec` `55 → 65 ms`, `subGain: 0`, zero air rush, zero debris).
- **Shift 3 (`LOW`):** Introduces subtle low-end weight (`subGain: 0.08`) with crisp tap.
- **Shift 4–6 (`MEDIUM`):** Substantial table impacts (`woodKnockHz` `215 → 175 Hz`, `subGain` `0.14 → 0.24`, `bodyDurationSec` `100 → 150 ms`, introducing desk micro-debris at Shift 6).
- **Shift 7–10 (`HIGH`):** Heavy to signature arena crash (`woodKnockHz` `158 → 110 Hz`, `subGain` `0.29 → 0.42`, `bodyDurationSec` `178 → 265 ms`, pre-impact air-displacement rush `0.06 → 0.22`, granular debris `0.13 → 0.26`, and secondary settle thud at Shift 9–10).

---

### 5. Version 1 Action SFX Definitions

| Action | Method | Synthesis Design |
| :--- | :--- | :--- |
| **Character Attack (Launch)** | `playAttack('INITIATE')` | Tight cloth/air lunge using filtered `warm` noise sweep + subtle low tension. |
| **Character Attack (Impact)** | `playAttack('IMPACT')` | Physical wood-and-body thud + crisp transient snap + short resonance tail. |
| **Equipment Attachment** | `playEquipmentAttach()` | Leather/cloth strap slide + dual-mode inharmonic steel latch click + low mechanical lock seat. |
| **Incident Authorization** | `playIncident()` | Urgent paper slap + stamp transient + kinetic air rush + tense minor-fifth swell. |
| **Policy Activation** | `playPolicy()` | Heavy oak gavel strike + warm institutional `C4–G4–C5` decree chord. |
| **Direct Strike** | `playDirectStrike()` | Air-cut buildup + heavy sub-supported smash + granular debris + brass fifth confirmation. |
| **Health Warning Stinger** | `playHealthWarningStinger()` | Soft low warm resonance warning stinger. |

---

### 6. Exact Restoration Instructions (Revert to SFX Version 1)

Because Version 2 preserves `src/ui/audio/sfxSynth.ts` intact (and supports Version 1 fallback & A/B auditioning), you can restore **exact** Version 1 behavior in either of two ways:

#### Option A — Full File-Level Restore from Snapshot
Run the following commands from `/Users/stevensm/antigravity/Booking-Wars`:

```bash
V1="/tmp/booking_wars_sfx_v1_snapshot_20261127_190355"
cp "$V1/src/ui/audio/sfxSynth.ts" src/ui/audio/sfxSynth.ts
cp "$V1/src/ui/audio/audioManager.ts" src/ui/audio/audioManager.ts
cp "$V1/src/ui/audio/AudioAuditionPanel.tsx" src/ui/audio/AudioAuditionPanel.tsx
cp "$V1/src/ui/screens/BattlefieldScreen.tsx" src/ui/screens/BattlefieldScreen.tsx
cp "$V1/src/ui/archive/tests/phase_audio_system.test.ts" src/ui/archive/tests/phase_audio_system.test.ts
```

Then verify integrity and checksums:

```bash
shasum -a 256 \
  src/ui/audio/sfxSynth.ts \
  src/ui/audio/audioManager.ts \
  src/ui/audio/AudioAuditionPanel.tsx \
  src/ui/screens/BattlefieldScreen.tsx \
  src/ui/archive/tests/phase_audio_system.test.ts
npx tsc --noEmit
npx tsx --test src/ui/archive/tests/phase_audio_system.test.ts
npm run build
```

*(Note: Version 2 files such as `src/ui/audio/sfxRegistry.ts` and `public/assets/audio/effect/*.wav` are non-invasive and can remain on disk without affecting Version 1 once the 5 files above are restored.)*

#### Option B — Runtime Engine Toggle (When Using Version 2 Codebase)
In Version 2's `AudioManager`, call `audioManager.setSfxEngineMode('SYNTH_V1')` (or use the Version 1 toggle in `?audio-audition=1`) to route all SFX playback directly through the preserved `SfxSynth` Version 1 engine.

---

## SFX VERSION 2 — DOWNLOADED LIBRARY EFFECTS — USER APPROVED (NOVEMBER 27, 2026)

### 1. Acceptance Status & Metadata

- **Version Identifier:** `SFX VERSION 2 — DOWNLOADED LIBRARY EFFECTS`
- **Acceptance Status:** **USER APPROVED** (Accepted Production Baseline)
- **User Approval Date:** November 27, 2026
- **Scope Approved:** After personally auditioning SFX Version 2, the user explicitly approved the current downloaded sound library selections, event/mechanic/card-ID assignments, Shift Length 1–10 deployment scaling, and overall sound design.
- **Production Default Mode:** `LIBRARY_V2` (`src/ui/audio/audioManager.ts`, default `sfxEngineMode = 'LIBRARY_V2'`).
- **Rollback Preservation:** **SFX Version 1** remains fully preserved in `/tmp/booking_wars_sfx_v1_snapshot_20261127_190355` and in-place via `src/ui/audio/sfxSynth.ts` (`SYNTH_V1` runtime fallback & A/B audition toggle).

### 2. Accepted Version 2 Baseline Files & SHA-256 Checksums

| Workspace Relative Path | SHA-256 Hash |
| :--- | :--- |
| `src/ui/audio/sfxRegistry.ts` | `da5dd78cfea7c644649314b9f49e37f785a2db24fd3bcab661cd6ad6240704d5` |
| `src/ui/audio/sfxLibraryPlayer.ts` | `a644e1b2faadbe793290b93785238002d9a0522c1748386cba8aa288fd775920` |
| `src/ui/audio/audioManager.ts` | `9d5e380186acdd0c00494d011c68a3816b8ccd7897e1b9d4121a1d415d0f303e` |
| `src/ui/audio/AudioAuditionPanel.tsx` | `a57e7a58a58082d2e8d2618e3e3a66d3f9964ea34ca2fdc96caa5907ec0f7853` |
| `src/ui/screens/BattlefieldScreen.tsx` | `d6d34040dfe5c0302f4d9633b1a6212d8189e43c5c454bb267d3b2b93df18fa0` |
| `src/ui/archive/tests/phase_audio_system.test.ts` | `98c53e11abbcabdc4d4c996b95c945e62ca2e436963c2ad6534eca024149ce12` |
| `docs/audio/BOOKING_WARS_SOUND_EFFECT_ASSIGNMENT_CATALOG.md` | `b150027f45aae03a902021b972e3ee71d94459d90b17afb565028947afa0ecba` |

- **Audio Library Assets:** 29 original `.wav` files in `public/assets/audio/effect/` (24 assigned, 5 preserved unused).
- **Preserved Music Assets:** All 4 accepted `.mp3` tracks in `public/assets/audio/` verified byte-for-byte unchanged against the Section 2 checksums above.
- **Preserved V1 Synth:** `src/ui/audio/sfxSynth.ts` verified byte-for-byte unchanged (`b6c45483427975cea2f85a7b8f6bd65daba59b8605c8480dc402dac3b879369e`).
- **Version 2 Post-Implementation Backup:** `/tmp/booking_wars_sfx_v2_post_20261127_192034`

### 3. Acceptance Evidence & Release Licensing Note

- **Implementation & Verification Report:** `SOUND_LIBRARY_INTEGRATION_REPORT.md` (November 27, 2026 — `11/11` audio/settings tests, `124/124` `npm test`, `0` TypeScript errors, clean `vite build`, live Chromium verification with `0` console errors and HTTP `200` on all requested `.wav` assets, and Independent QA audit pass prior to user listening approval).
- **Assignment Traceability:** `docs/audio/BOOKING_WARS_SOUND_EFFECT_ASSIGNMENT_CATALOG.md`.
- **Distribution / Licensing Consideration (Non-Blocking for Local Dev):** The 29 `.wav` files in `public/assets/audio/effect/` are user-provided downloads from the Hearthstone Wiki and remain subject to rights verification or replacement before any public or commercial distribution of BOOKING WARS.

