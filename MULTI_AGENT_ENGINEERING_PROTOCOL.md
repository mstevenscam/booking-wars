# BOOKING WARS — MULTI-AGENT ENGINEERING PROTOCOL
## Permanent Development Workflow & Collaboration Specification

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Document Version:** 1.0.0  
**Effective Date:** November 16, 2026  
**Status:** Canonical Project Standard

---

## 1. PURPOSE & PRINCIPLES

As **BOOKING WARS** scales in complexity across its core deterministic game engine, historical physical card archive, responsive tactical battlefield, and real-time audio/visual presentation layers, development transitions from ad-hoc single-agent execution to a disciplined, multi-agent engineering workflow.

The core objectives of this protocol are:
1. **Accelerate Cycle Times:** Execute independent discovery, research, and audit tasks concurrently without blocking the main workflow.
2. **Eliminate Concurrency Clashing:** Guarantee that two agents never independently write to the same source files or mutate shared interfaces concurrently.
3. **Elevate Code Quality & Rigor:** Subject all changes to an independent QA verification pass that actively attempts to falsify assertions rather than merely confirming implementation claims.
4. **Prevent Regressions:** Enforce strict behavioral test gates before and after every development pass.
5. **Preserve Architectural Invariants:** Maintain strict separation between pure TypeScript engine logic, UI presentation components, and permanent archival storage.
6. **Protect User & Archival Data:** Guarantee that original card scans, Photoshop templates, IndexedDB records, and saved tournament decks are never reset, overwritten, or clobbered.

**Accountability Rule:**  
**Antigravity (AG)** serves as Lead Engineer and retains sole accountability for final application integrity, architecture, integration, and delivery.

---

## 2. ANTIGRAVITY SUBAGENT CAPABILITIES & CONSTRAINTS

This protocol is built directly on the verified operational capabilities and constraints of the Google Antigravity environment:

### Verified Capabilities
1. **Subagent Launch Mechanisms:**
   - **`invoke_subagent`:** Programmatically launches asynchronous subagents with explicit `TypeName`, `Role`, `Model`, `Workspace`, and `Prompt`.
   - **Built-in Agent Types:**
     - `self`: Inherits full parent capabilities (file creation/editing, command execution, tools, system prompt).
     - `research`: Read-only specialist (codebase exploration, file reading, web search; sandboxed without network or write access).
     - `browser`: Headless/webview browser operator (navigates live applications at `http://localhost:3001/`, inspects DOM, executes UI workflows, captures screenshots).
     - `image-generator`: Standalone image generation from briefs.
   - **`define_subagent`:** Dynamically defines session-persistent custom subagents with granular tool configurations (`EnableWriteTools`, `EnableSubagentTools`, `EnableMCPTools`).
   - **Native Swarm (`swarm` tool / `/teamwork`):** Alternative model where multiple workers collaborate via a public shared message board with a dedicated coordinator.
2. **Concurrency:** Multiple subagents can be launched in parallel or sequentially. They execute in the background asynchronously without blocking the lead agent.
3. **Workspace Inheritance:** By default (`Workspace: "inherit"`), subagents operate directly on the project repository filesystem (`/Users/stevensm/antigravity/Booking-Wars`).
4. **Independent Execution & Verification:** Subagents can independently run shell commands (`node --test`, `npm run build`, `tsc --noEmit`) and perform live browser verification.
5. **Reporting Channel:** Subagents communicate directly back to the lead agent's conversation context upon task completion via reactive wakeups (zero polling required).

### Verified Constraints & Critical Risks
1. **No Active Git Repository:** The workspace is a standalone folder without Git version control (`git status` exits code 128). Therefore, Git branches, cherry-picks, and merge conflict resolution tools are unavailable.
   - *Requirement:* All snapshots, pre-work protections, and rollbacks must use verified physical filesystem backups (e.g., in `/tmp/booking_wars_...`).
2. **Write Concurrency Risk (Clobbering):** When multiple subagents run with `Workspace: "inherit"` and write tools enabled, simultaneous edits to the same file or overlapping lines will cause race conditions, incomplete writes, and code destruction.
   - *Requirement:* **Concurrent tasks must be read-only.** All implementation tasks modifying code must either have mutually exclusive file ownership or be strictly serialized by AG.
3. **Context & Token Budget:** Spawning excessive subagents creates coordination overhead and token exhaustion. Swarms must remain lean: **2 to 3 specialists maximum** per task slice.
4. **No External Agent-to-Agent Mesh in Standard Mode:** Standard `invoke_subagent` subagents report to the Lead Agent (AG); they do not broadcast peer-to-peer unless explicitly provided each other's conversation IDs or orchestrated via Native Swarm.

---

## 3. PERMANENT SPECIALIST ROLES

Five logical engineering roles govern all Booking Wars development. Depending on the task, these are deployed as dedicated subagents or specialized prompt profiles:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        LEAD ENGINEER (AG)                              │
│   Architecture · Task Allocation · File Ownership · Integration · QA   │
└───────┬───────────────────┬────────────────────┬───────────────────────┘
        │                   │                    │
        ▼                   ▼                    ▼
┌───────────────┐   ┌───────────────┐    ┌───────────────┐
│  GAME ENGINE  │   │  CARD ARCHIVE │    │    UI & UX    │
│  SPECIALIST   │   │   & DATA      │    │  SPECIALIST   │
└───────┬───────┘   └───────┬───────┘    └───────┬───────┘
        │                   │                    │
        └───────────────────┼────────────────────┘
                            │
                            ▼
            ┌───────────────────────────────┐
            │   INDEPENDENT QA & AUDIT      │
            │          SPECIALIST           │
            └───────────────────────────────┘
```

### A. Lead Engineer (AG)
- **Primary Owner:** Overall application health, architecture, planning, file ownership assignment, and user communication.
- **Responsibilities:**
  - Performs Stage 0 validation and creates verified pre-implementation backups.
  - Decomposes work orders into discrete, non-colliding specialist assignments.
  - Reviews all specialist findings, resolves conflicting recommendations, and creates consolidated implementation plans.
  - Integrates all changes and conducts comprehensive end-to-end regression testing.
  - Only entity authorized to approve merges and write final user deliverables.

### B. Game Engine Specialist
- **Primary Domain:** `/Users/stevensm/antigravity/Booking-Wars/src/engine/`
- **Responsibilities:**
  - Game state representation, lifecycle triggers (`ON_PLAY` vs `ON_DEPLOY`), and phase management (`SHIFT_START` through `CLOCK_OUT`).
  - Tactical slot assignment, combat calculations, Guard intercepts, ablative Buffer mechanics, Morale damage, and exhaustion.
  - AI engine decision modeling (`aiOpponent.ts` engine integration).
  - Deterministic state-based actions (SBAs) and PRNG reproducibility.
- **Invariants:**
  - `src/engine/` must remain pure TypeScript.
  - Zero imports of React, DOM APIs, CSS, browser storage, or UI view models into the engine.

### C. Card Archive & Data Specialist
- **Primary Domain:** `/Users/stevensm/antigravity/Booking-Wars/src/ui/archive/` (storage, pairing, import/export, lease tracking)
- **Responsibilities:**
  - Persistent IndexedDB storage (`BookingWarsArchiveDB`), version migrations (`DB_VERSION`), and store integrity.
  - Two-sided physical card archive pairing, asset normalization, and cryptographic checksum validation.
  - Playable card definitions, conversion modals, and live bridge mapping (`cardBridge.ts`, `cardArtworkManager.ts`).
  - Tournament-legal saved decks (`SavedDeckService`), roster validation rules (30-card compliance, max 2 copies, max 1 supervisor).
- **Invariants:**
  - Original card scan binaries and Photoshop templates must never be modified or deleted.
  - IndexedDB stores must never be cleared or reset as a troubleshooting shortcut.
  - Temporary `blob:` URLs must never be persisted into persistent storage records.

### D. UI & UX Specialist
- **Primary Domain:** `/Users/stevensm/antigravity/Booking-Wars/src/ui/screens/`, `src/ui/components/`, `src/index.css`
- **Responsibilities:**
  - Sandstone battlefield mat, four corner dioramas, hero alcoves, and conveyor presentation.
  - Responsive layout scaling across standard desktop/laptop viewports (1920x1080, 1440x900, 1366x768, 1280x720) without window scrollbars.
  - Card rendering (`CardView.tsx`, `BoardMinionTile.tsx`, `HandFan.tsx`), holographic foils, and stat medallions.
  - Combat choreographies: attack anticipation, strike trajectories, board micro-shudder, clash/buffer bursts, and floating damage medallions.
  - Accessibility standards, reduced-motion overrides (`@media (prefers-reduced-motion: reduce)`), and audio/screen-shake settings.
- **Invariants:**
  - Must preserve established Booking Wars visual identity and physical tabletop atmosphere.
  - Must respect engine state immutability (presentation components must never alter game logic).

### E. Independent QA & Audit Specialist
- **Primary Domain:** Read-only audit across all domains, test suites (`src/**/*.test.ts`), and live browser verification.
- **Responsibilities:**
  - Reviews proposed implementation plans for omissions, architectural leaks, and edge-case hazards.
  - Conducts independent code reviews verifying real code execution paths vs cosmetic or string-matching tests.
  - Executes live browser audits verifying visual alignments, interaction states, and animation timings.
  - Validates that all test counts, suite counts, and pass rates are accurately reported.
- **Independence Mandate:**
  - QA must never merely rubber-stamp implementation claims.
  - QA must report defects, regressions, and unverified assumptions explicitly and separately from feature suggestions.

---

## 4. PARALLEL INVESTIGATION PROTOCOL

Parallelism is authorized during **investigation, diagnosis, and audit phases**, where multiple specialists inspect distinct areas of the codebase without modifying files.

### Investigation Briefing Schema
When invoking a specialist subagent for an investigation, AG must provide:
1. **Target Area:** Exact subsystem, files, and observed symptoms.
2. **Access Mode:** STRICTLY READ-ONLY (no file modifications).
3. **Required Deliverable:** Structured findings adhering to Section 4.1.

### 4.1 Specialist Return Format
Every specialist subagent must report findings in the following format:
```markdown
### [Specialist Name] Investigation Report
1. **Observed Behavior:** What the subsystem actually does at runtime.
2. **Root Cause Analysis:** Exact files, lines, and functions responsible.
3. **Supporting Evidence:** Test execution output, code traces, or storage inspects.
4. **Recommended Minimal Fix:** Precise proposed changes conforming to existing architecture.
5. **Potential Risks & Edge Cases:** Side effects on other subsystems.
6. **Required Regression Tests:** Specific behavioral test cases needed to prove resolution.
7. **Uncertainties / Blockers:** Any aspects that could not be verified directly.
```

---

## 5. FILE OWNERSHIP & CONFLICT PREVENTION RULES

To eliminate edit collisions in a non-git workspace:
1. **Exclusive File Ownership:** Every file slated for modification in an implementation stage must have a single assigned specialist owner.
2. **Zero Overlapping Edits:** Two agents must never independently edit the same file simultaneously.
3. **Declaration Before Modification:** Specialists must declare their target files and receive explicit AG authorization before writing changes.
4. **Shared Interface Protocol:** If a feature requires changes to a shared file (e.g. `matchBridge.ts` or `types.ts`), AG must either:
   - Perform the shared interface edit first before delegating dependent files; OR
   - Serialize the implementation passes so agents modify the shared file sequentially.
5. **Lead Integration Check:** AG inspects all diffs on the filesystem before declaring any stage integrated.

---

## 6. MANDATORY 7-STAGE DEVELOPMENT LIFECYCLE

Every non-trivial engineering task in Booking Wars must proceed through these seven sequential gates:

```
┌────────────────────────────────────────────────────────┐
│  STAGE 0: Baseline Verification & Pre-Work Backup      │
└───────────────────────────┬────────────────────────────┘
                            ▼
┌────────────────────────────────────────────────────────┐
│  STAGE 1: Parallel Specialist Investigations (Read-Only)│
└───────────────────────────┬────────────────────────────┘
                            ▼
┌────────────────────────────────────────────────────────┐
│  STAGE 2: Consolidated Implementation Plan (Lead AG)   │
└───────────────────────────┬────────────────────────────┘
                            ▼
┌────────────────────────────────────────────────────────┐
│  STAGE 3: Partitioned Implementation (Exclusive Files) │
└───────────────────────────┬────────────────────────────┘
                            ▼
┌────────────────────────────────────────────────────────┐
│  STAGE 4: Lead Integration & Initial Testing           │
└───────────────────────────┬────────────────────────────┘
                            ▼
┌────────────────────────────────────────────────────────┐
│  STAGE 5: Independent QA & Edge-Case Audit             │
└───────────────────────────┬────────────────────────────┘
                            ▼
┌────────────────────────────────────────────────────────┐
│  STAGE 6: Verification Gate (Types, Build, Full Suite) │
└───────────────────────────┬────────────────────────────┘
                            ▼
┌────────────────────────────────────────────────────────┐
│  STAGE 7: Post-Work Backup, Documentation & Delivery   │
└────────────────────────────────────────────────────────┘
```

### Stage 0 — Baseline & Protection
1. Confirm active workspace is `/Users/stevensm/antigravity/Booking-Wars`.
2. Run full test suite and record baseline test count and suite count.
3. Create a timestamped, verified pre-implementation backup outside the workspace (`/tmp/booking_wars_<stage>_backup_<timestamp>`).
4. Identify protected files, archive directories, and user data.
5. Confirm exact authorized task scope.

### Stage 1 — Parallel Specialist Investigation
1. Deploy 1–3 specialist subagents in parallel for targeted read-only investigation.
2. Collect root causes, file locations, and supporting evidence.
3. Identify cross-cutting dependencies and potential file overlaps.

### Stage 2 — Consolidated Implementation Plan
Lead AG reviews specialist reports and creates a unified implementation plan detailing:
- Exact proposed code edits by file and function.
- Explicit file ownership table.
- Execution sequence (serialized vs partitioned).
- Dedicated regression test design.
- Verification criteria.

### Stage 3 — Partitioned Implementation
- Specialists implement authorized changes strictly within their owned files.
- No unrelated refactoring or dependency modifications.
- Existing naming conventions, error-handling patterns, and styling preserved.

### Stage 4 — Lead Integration
- Lead AG reviews all filesystem edits.
- Verifies that shared interfaces, bridge types, and component props align.
- Runs targeted tests for modified files.

### Stage 5 — Independent QA & Audit
- Independent QA specialist evaluates the implemented code against original work order requirements.
- Verifies edge cases (boundary values, exhaustion resets, storage failures, viewport extremes).
- Confirms tests prove real behavior rather than asserting trivial class strings or mocks.
- Returns explicit PASS / FAIL findings with defect details if any are discovered.

### Stage 6 — Comprehensive Verification Gate
Must pass all four gates without exception:
1. **Full Test Suite:** All test suites pass (100% pass rate, zero regressions).
2. **TypeScript Compilation:** `npx tsc --noEmit` exits with 0 errors.
3. **Production Build:** `npm run build` completes successfully.
4. **Browser & UI Verification:** Live dev server (`http://localhost:3001/`) checked via browser subagent or headless verification.

### Stage 7 — Delivery & Reporting
1. Create verified post-implementation backup (`/tmp/booking_wars_<stage>_post_backup_<timestamp>`).
2. Generate comprehensive Markdown report artifact in `<appDataDir>/brain/<conversation-id>/`.
3. Provide user-facing delivery summary with clear file links and status table.

---

## 7. PROJECT-SPECIFIC PROTECTED ARCHITECTURE

All agents must strictly respect these immutable project boundaries:

| Subsystem | Boundary & Protection Rule |
| :--- | :--- |
| **Core Game Engine** | Pure TypeScript only (`src/engine/`). No React, DOM, IndexedDB, or UI view types may ever be imported into the engine. Game logic must remain 100% deterministic and headless. |
| **Physical Archive Assets** | Original card scans, Photoshop templates, and raw asset binaries in `public/` and IndexedDB must never be modified, deleted, compressed, or overwritten. |
| **Browser Storage** | IndexedDB stores (`archive_records`, `archive_binaries`, `derived_thumbnails`, `playable_definitions`) and user saved decks must never be cleared or reset as a troubleshooting shortcut. |
| **Artwork URLs** | Temporary object URLs (`blob:http...`) generated via `URL.createObjectURL` are transient in-memory leases and must never be saved into permanent database records. |
| **External Network / Drive** | Google Drive sync, external APIs, and internet telemetry must remain disabled unless explicitly authorized. |
| **Dependencies** | No packages may be installed, upgraded, or removed from `package.json` without explicit user authorization. |
| **Version Control Assumptions** | Do not assume Git or GitHub tools are functional. Rely on verified physical file backups. |

---

## 8. RIGOROUS TESTING STANDARDS

Tests must prove real runtime behavior.

### High-Value Testing Patterns (Required)
- **Engine State Transitions:** Calling action dispatchers and verifying exact numerical stamina, buffer, and morale deltas across multi-turn sequences.
- **Persistence Verification:** Writing entities to `archiveStorage`, closing the connection, re-opening, and verifying full deserialization and key integrity.
- **Lifecycle Resilience:** Instantiating screen controllers, calling `dispose()`, calling `load()` again, and verifying safe re-acquisition of resources without throwing disposed-object errors.
- **Viewport Constraints:** Asserting responsive CSS clamping classes (`max-h-[calc(100vh-53px)]`, `overflow-hidden`) that mathematically prevent container overflow.

### Insufficient Testing Patterns (Prohibited as Proof of Behavior)
- Asserting only that a CSS class name string exists in JSX without verifying the underlying calculation or style rule.
- Relying exclusively on trivial mocks that mimic the test author's expectations rather than calling production bridge logic.
- Verifying only static SSR string output without executing interactive event handlers.
- Assuming an application is functional merely because a local server process is running.

---

## 9. QA AGENT INDEPENDENCE & DEFECT ESCALATION

The Independent QA Specialist operates under strict independence rules:
1. **No Rubber-Stamping:** QA is explicitly mandated to attempt to break the implementation and find uncovered edge cases.
2. **Defect Escalation:** When QA identifies an issue:
   a) QA documents exact reproduction steps, expected vs actual behavior, and affected files.
   b) Lead AG acknowledges the defect, pauses progression to Stage 6, and assigns remediation to the responsible specialist.
   c) Specialist implements the correction.
   d) QA re-verifies the fix independently before progression resumes.
3. **Scope Non-Expansion:** QA reports out-of-scope opportunities as recommendations for future work orders, never as blocking defects for the current stage.

---

## 10. PROTOCOL INTEGRATION INTO ANTIGRAVITY

To persist this protocol across future Antigravity sessions:
1. **Canonical Repository Standard:** This document is permanently saved at:  
   `/Users/stevensm/antigravity/Booking-Wars/MULTI_AGENT_ENGINEERING_PROTOCOL.md`
2. **Antigravity Rule Integration (`AGENTS.md`):**  
   To enable Antigravity to automatically load these collaboration rules upon opening the workspace, a root-level `AGENTS.md` or `.agents/rules/multi_agent_workflow.md` can link to this protocol.
3. **Execution Ready:** In all subsequent development prompts, Lead AG will cite this protocol to structure specialist assignments, file ownership, and verification gates.
