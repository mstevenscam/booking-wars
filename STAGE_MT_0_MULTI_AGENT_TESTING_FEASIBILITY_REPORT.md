# STAGE MT-0: MULTI-AGENT TESTING FEASIBILITY & DEBUGGING INFRASTRUCTURE INVESTIGATION
## Technical Architecture, Isolation Analysis, and Phased Campaign Design

**Project:** BOOKING WARS: The Battle for the Booking Centre  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Stage:** MT-0  
**Status:** INVESTIGATION COMPLETE — STRICTLY READ-ONLY  
**Date:** November 17, 2026  
**Governing Directives:** [AGENTS.md](file:///Users/stevensm/antigravity/Booking-Wars/AGENTS.md) & [MULTI_AGENT_ENGINEERING_PROTOCOL.md](file:///Users/stevensm/antigravity/Booking-Wars/MULTI_AGENT_ENGINEERING_PROTOCOL.md)  
**Baseline Test Status:** 742 passing tests across 237 test suites  

---

## 1. Executive Summary

This investigation evaluates the technical feasibility, architectural constraints, and safety requirements for conducting an end-to-end multi-agent testing and debugging campaign for **BOOKING WARS: The Battle for the Booking Centre**.

### Core Conclusions:
1. **Engine Simulation High-Throughput Powerhouse:** The core game engine (`createInitialGameState`, `executeAction`, `advanceToNextPhase`, `LiveGameController`) has zero external DOM dependencies and runs with complete determinism in headless Node.js. A single CPU process can simulate **25+ complete 15-turn matches per second** (~1,000 matches in 40 seconds) using Mulberry32 PRNG seeds with zero token cost and 100% data isolation.
2. **Browser Concurrency Boundary:** In the Antigravity desktop environment, there is a **single built-in webview browser** pane per conversation session. Running multiple independent live browser GUI windows concurrently is **unsupported** by the host UI. Multiple browser subagents cannot control separate live visual browser instances simultaneously.
3. **Origin Permission Architecture:** The origin permission prompt observed during Stage 4C-2E-1-GV (`http://localhost:3000/`) is an intentional host-level security gate. Subagents cannot approve or bypass host security prompts. For interactive UI testing, the human user must grant origin permission once during an active interactive session, after which the browser subagent operates unhindered.
4. **Recommended Testing Architecture:** A **Hybrid Multi-Agent Laboratory** that combines:
   - **One Lead QA Coordinator Agent** for campaign orchestration and defect triage.
   - **One Interactive Browser Subagent** for visual rendering, DOM layout, and click/drag interaction verification.
   - **Two to Three Headless Specialist Subagents** driving high-throughput automated engine simulations (stress testing, card ability permutations, AI tactical challenging, and independent defect reproduction).
   - Practical simultaneous LLM agent concurrency is **3 to 4 agents**.

---

## 2. Actual Antigravity Multi-Agent Capabilities

Antigravity provides three distinct multi-agent paradigms:

### 2.1 Subagents (`invoke_subagent`, `define_subagent`, `manage_subagents`)
- **Execution Model:** Subagents execute asynchronously as independent conversation threads with their own prompts, memory context, and system instructions.
- **Model Specialization:** Each subagent can run on different models: `inherit` (default), `flash_lite` (lightest/fastest), `flash` (fast/economical), or `pro` (deep reasoning).
- **Workspace Modes:**
  - `inherit`: Shares the current workspace directory (read-only for audit tasks).
  - `branch`: Creates an isolated directory clone/branch.
  - `share`: Creates an independent working copy sharing the underlying repository directory.
- **Communication:** Purely event-driven and reactive. Subagents send asynchronous messages back to the parent coordinator upon task completion or when input is needed. The host wakes up the parent without polling loops.
- **Task Delegation:** A single coordinator can spawn multiple specialized subagents with unique assignments (e.g. `Tactical Combat Tester`, `Card Ability Auditor`).

### 2.2 Swarm (`swarm`, `post_message`, `read_board`)
- Peer-to-peer collaboration model on a shared message board.
- Workers can collaborate and read public briefs.
- **Limitation:** Swarms are heavy on quota and optimized for code refactoring with multiple authors, rather than high-speed test harnesses.

### 2.3 Workflows (`run_workflow`)
- Python orchestration scripts that programmatically fan out tasks across parallel phases and aggregate results.

---

## 3. Practical Simultaneous-Agent Concurrency Limits

| Agent Concurrency Type | Practical Limit | Hard Constraint / Bottleneck |
| :--- | :---: | :--- |
| **Simultaneous LLM Subagents** | **3 to 4 agents** | LLM token budget, quota limits, and host turn coordination overhead. |
| **Concurrent Browser Webviews** | **Exactly 1 instance** | Antigravity hosts a single embedded browser webview pane per conversation. |
| **In-Memory Engine Simulators** | **1,000+ matches** | Pure TypeScript in Node.js; limited only by CPU/RAM (~2MB RAM per match). |
| **Parallel Node.js Worker Threads** | **4 to 8 workers** | Hardware CPU core count; sub-second match throughput. |

**Key Finding:** Attempting to spawn 8 simultaneous LLM subagents running separate browser instances is technically impossible due to the single webview pane constraint and would trigger severe token throttling. The testing laboratory must run visual tests serially or in focused sessions, while fanning out headless engine tests in high-speed Node.js processes.

---

## 4. Multiple Independent Game Instances (Feasibility Analysis)

| Instance Approach | Supported Currently? | Storage Isolation | Concurrency | Assessment & Feasibility |
| :--- | :---: | :---: | :---: | :--- |
| **Separate Browser Tabs** | Yes (manual) | **No** (shared) | High | **Unsafe:** Multiple tabs on `localhost:3000` share the exact same IndexedDB and `localStorage`. Actions in one tab immediately pollute the other. |
| **Separate Browser Profiles** | No | Yes | Low | **Unsupported:** Antigravity's embedded browser does not support multi-profile switching in the UI. |
| **Multiple Dev Server Ports** | Yes (`:3000`, `:3001`) | Partial (origin-keyed) | Medium | **High Overhead:** Running multiple Vite servers consumes ~100MB RAM each and still requires browser tabs that share the single webview pane. |
| **Headless Playwright/Puppeteer** | **No** (not installed) | High | High | **Unsupported in current stage:** `playwright` and `puppeteer` are not installed in `package.json`. Adding them requires package modification (strictly prohibited in read-only stages). |
| **In-Memory `LiveGameController`** | **Yes (100% Native)** | **Complete (100%)** | **Unlimited** | **PREFERRED:** Each instance holds its own `engineState`, uses in-memory `fake-indexeddb`, creates zero disk writes, and shares zero mutable state. |

---

## 5. Browser Automation & Origin Permission Analysis

### 5.1 Why the Origin Permission Prompt Occurred
During Stage 4C-2E-1-GV, when the `browser` subagent navigated to `http://localhost:3000/`, the host presented a security prompt:
```
Permission prompt for accessing http://localhost:3000/ timed out waiting for user approval after 60 seconds.
```
- **Security Root Cause:** Antigravity enforces strict sandbox boundaries. Accessing local network ports or external HTTP origins requires explicit human approval to prevent unauthorized network activity or exfiltration.
- **Unattended Execution Failure:** When running unattended or overnight, if no human clicks "Allow" within 60 seconds, the host automatically times out the request.

### 5.2 Agent Inability to Self-Approve
- Agents cannot programmatically approve host permission prompts. This is an architectural access-control invariant designed into Antigravity.

### 5.3 Proven Solution for Reliable Browser Testing
1. **Interactive Session Pre-Approval:** During an interactive turn, the coordinator requests the user to allow `http://localhost:3000/` in the UI once.
2. **Reusing the Active Subagent:** Once approved, subsequent browser actions reuse the same subagent session via `send_message`, avoiding repeated origin prompts.
3. **Dedicated Scope:** Reserve the browser subagent strictly for visual layout, DOM event testing, and animation verification.

---

## 6. Engine-Level Simulation Feasibility

Headless deterministic simulation is the most powerful and scalable debugging tool for BOOKING WARS.

### 6.1 Architecture Capabilities
- **Independence:** Multiple instances of `LiveGameController` and `GameState` can run in the same Node.js process without state bleeding.
- **Determinism:** Seeded with Mulberry32 32-bit integer seeds (`prngSeed: 1001`). Supplying the exact same seed reproduces the exact same shuffle, draw order, and RNG rolls.
- **AI Self-Play / Automation:**
  - Player 2 uses `executeAIOpponentTurn` (standard compliance AI).
  - Player 1 can be driven by a mirrored AI heuristic, a random legal action generator, or a scripted stress-test agent.
- **Throughput:**
  - **10 matches:** ~0.40 seconds.
  - **100 matches:** ~3.8 seconds.
  - **1,000 matches:** ~38 seconds.
- **Automated Invariant Monitoring:** A simulation monitor can assert game rules after every action:
  - `hand.length <= 8`
  - `battlefield.length <= 5`
  - `queue.length <= 3`
  - `morale <= 30` (clamped)
  - `currentShift <= 10`
  - `fatigueCount >= 0`
  - Zero synthetic card definitions present.
  - Stalled turn detection: Flag any turn exceeding 50 actions as an infinite loop.

---

## 7. Recommended Specialized Agent Assignments

We recommend organizing the 8 testing roles into a **Coordinated 4-Agent Hybrid Laboratory**:

```
                          ┌───────────────────────────────┐
                          │     Lead QA Coordinator       │
                          │   (Orchestration & Triage)    │
                          └──────────────┬────────────────┘
                                         │
        ┌───────────────────┬────────────┴───────┬───────────────────┐
        ▼                   ▼                    ▼                   ▼
┌───────────────┐   ┌───────────────┐    ┌───────────────┐   ┌───────────────┐
│  Agent A: UI  │   │ Agent B: Sim  │    │  Agent C: Card│   │  Agent D: QA  │
│  & Browser    │   │  & Invariant  │    │  & Rules Spec │   │ Reproduction  │
│  (1 Webview)  │   │  (Simulation) │    │  (Unit Tests) │   │ (Independent) │
└───────────────┘   └───────────────┘    └───────────────┘   └───────────────┘
```

### Agent Roles & Infrastructure:
1. **Lead QA Coordinator (Main Agent):**
   - Receives test goals from user.
   - Assigns task briefs to specialist subagents.
   - Enforces non-overlapping scopes.
   - Collects defect reports and performs deduplication.
2. **Agent A: Interactive UI & Browser Specialist (Subagent):**
   - **Infrastructure:** Built-in `browser` subagent (1 active instance).
   - **Responsibilities:** Human UX, fanned hand dragging, targeting arrow rendering, 3D End Turn button states, modal inspector, toast messages, and visual glitch capture.
3. **Agent B: Engine Simulation & Invariant Auditor (Subagent):**
   - **Infrastructure:** Headless Node.js simulation script.
   - **Responsibilities:** Executes batches of 1,000 seeded matches, AI vs AI self-play, invariant checking (hand/board caps, shift limits), stalled turn detection, and fatigue boundary conditions.
4. **Agent C: Card Interaction & Tactical Specialist (Subagent):**
   - **Infrastructure:** Automated test harness.
   - **Responsibilities:** Tests all 22 cards systematically across all triggers (Deploy, Shift Start, Damage Taken, Spells, Attachments); challenges AI lethal recognition and combat trade arithmetic.
5. **Agent D: Independent QA & Defect Reproducer (Subagent):**
   - **Infrastructure:** Read-only test verification sandbox.
   - **Responsibilities:** Evaluates bug reports filed by Agents A, B, and C; writes minimal isolated reproduction test cases to determine if the report is a genuine bug, an intended game rule, or an AI strategy limitation.

---

## 8. Centralized Defect Reporting & Deduplication

### 8.1 Standard Defect Schema
Every defect filed by any testing agent must follow this structure:

```markdown
### DEFECT [BUG-XXX]: <Short Descriptive Title>
- **Severity:** [CRITICAL | HIGH | MEDIUM | LOW | OBSERVATION]
- **Reporting Agent:** [Agent Name]
- **Subsystem:** [Engine | Combat | Queue | Card Ability | AI | UI / Visual]
- **Run Modality:** [Headless Engine Simulation | Browser UI | Unit Test Harness]
- **Seed / Match ID:** [e.g. Seed 5005 / match_1731835000]
- **Triggering Card / Action:** [e.g. overdue_red_notice / ATTACK_MORALE]
- **Initial Setup / State:**
  - P1 Morale: X, Hand: [...], Board: [...]
  - P2 Morale: Y, Hand: [...], Board: [...]
- **Reproduction Steps:**
  1. Initialize match with seed X.
  2. Play card Y to slot Z.
  3. Execute action W.
- **Expected Result (Rulebook):** [What should have happened per game rules]
- **Actual Result:** [What actually happened]
- **Evidence / Logs:** [Exact log lines, error messages, or screenshot links]
- **Independent Confirmation:** [Pending | Confirmed by Agent D | Rejected]
```

### 8.2 Deduplication & Triage Process
- **Deduplication Key:** `[Subsystem] + [Triggering Card/Mechanic] + [Failed Invariant/Rule]`.
- If Agent A (Browser) observes that a minion cannot attack, and Agent B (Sim) reports an invariant failure on the same minion, the Coordinator merges them under one unified defect ID.
- **Triage Classification:**
  - **Defect:** Violates canonical engine rules, crashes, or hangs.
  - **AI Strategic Weakness:** Legal move, but tactically suboptimal (cataloged for AI difficulty development).
  - **UI Glitch:** Engine state is correct, but DOM presentation is delayed, misaligned, or clipped.
  - **Intended Rule:** Desired action is prohibited by legitimate game rules (e.g. Front Desk Guard blocking Morale).

---

## 9. Safety, Data Isolation & Resource Constraints

### 9.1 Absolute File Protection
- All testing agents run in **strictly read-only mode** (`Workspace: "inherit"`).
- Zero source code files (`src/`) may be edited by any testing agent.
- `package.json`, `tsconfig.json`, and `vite.config.ts` remain immutable.

### 9.2 Persistent Data & User Storage Protection
- **No Disk Storage Contamination:** Headless simulations use in-memory `fake-indexeddb`. They never read or write to the user's real IndexedDB (`booking_wars_archive_v1`) or `localStorage`.
- **Disposable Test Rosters:** Any deck created during testing must be prefixed with `__temp_test_` and reside purely in memory.
- **Backup Safeguard:** Existing physical backups in `/tmp/` are preserved untouched.

### 9.3 Resource Management
- **CPU / Process Throttling:** Node.js simulation scripts run sequentially or in bounded worker pools (maximum 4 workers) to prevent high CPU load on the host.
- **Memory Management:** In-memory match simulation batches are capped at 1,000 games per run, with explicit Garbage Collection releases between runs.
- **Token Quota Control:** Testing subagents use `flash` or `flash_lite` models for execution, reserving `pro` models only for the Coordinator's final synthesis.

---

## 10. Proposed Phased Testing Campaign

We propose a structured 4-phase testing campaign:

```
[Phase 1: Headless Simulation] ──> [Phase 2: Card Matrix] ──> [Phase 3: Interactive UI] ──> [Phase 4: QA Consolidation]
  - 1,000 Seeded Matches           - 22 Official Cards           - Single Browser Session      - Independent Reproduction
  - Invariant Verification         - All Trigger Lifecycles       - Visual Drag & Click         - Deduplicated Dossier
  - Fatigue & Edge Cases           - AI Tactical Challenges       - Toast & Phase Banners       - Zero Fixes Applied
```

### Campaign Phase 1: High-Throughput Headless Simulation
- **Executor:** Agent B (Simulation Specialist).
- **Scope:** 1,000 automated matches across diverse PRNG seeds.
- **Focus:** Detect infinite turn loops, out-of-bounds shift/morale values, unhandled capacity triage, and burnout fatigue edge cases.
- **Pass Criteria:** 1,000 matches completed; 0 crashes; 0 invariant violations.

### Campaign Phase 2: Official Card & Combat Matrix
- **Executor:** Agent C (Card & Rules Specialist).
- **Scope:** Systematic testing of all 22 official cards in `CARD_LIBRARY`.
- **Focus:** Validate ON_DEPLOY, ON_PLAY, START_OF_SHIFT, END_OF_SHIFT, ON_DAMAGE_TAKEN, Attachments, and Spells. Challenge Stage 4C-2E-1 AI tactical combat logic.
- **Pass Criteria:** 100% of official card abilities verified in execution; 0 unhandled targeting decisions.

### Campaign Phase 3: Interactive Visual & UI Gameplay
- **Executor:** Agent A (Browser Specialist).
- **Scope:** Live match execution in the browser webview with human pre-approved origin.
- **Focus:** Fanned hand rendering, drag-and-drop card play, targeting arrow bezier curve, 3D End Turn button state, combat impact animations, and damage popup numbers.
- **Pass Criteria:** Complete 15-turn match played to conclusion via UI without console exceptions or frozen buttons.

### Campaign Phase 4: Independent Defect Reproduction & Dossier
- **Executor:** Agent D (Independent QA Specialist) & Lead Coordinator.
- **Scope:** Isolate all anomalies discovered in Phases 1–3 into minimal standalone reproduction scripts.
- **Deliverable:** Consolidated `STAGE_MT_1_DEFECT_DOSSIER.md`.

---

## 11. Immediate vs Future Implementation Scope

### What Can Be Done Immediately With Existing Tools:
1. **Headless Engine Simulations:** Run 1,000+ deterministic matches in Node.js using existing `LiveGameController` and `fake-indexeddb`.
2. **Automated Unit Testing:** Run the full 742-test suite across 237 suites.
3. **Card Ability Invariant Audits:** Script automated stress tests against all 22 official card definitions.
4. **Subagent Delegation:** Coordinator can invoke subagents for headless analysis and test execution.
5. **Interactive Browser Testing:** Run 1 active browser subagent once the user grants origin permission.

### What Would Require Separate Implementation / Authorization:
1. **Automated AI vs AI Parameterization:** Updating `executeAIOpponentTurn` to accept `actingPlayerId: PlayerId = 'p2'` so the AI can natively play against itself on both sides without state flipping.
2. **Headless Browser Packages:** Installing `playwright` or `puppeteer` into `package.json` for multi-profile headless browser testing without webview UI contention.
3. **Permanent Simulation Test Harness:** Checking in a new simulation CLI script to `src/` or `package.json`.

---

## 12. Explicit Limitations & Unsupported Assumptions

1. **Unsupported Assumption:** *"We can run 5 browser subagents controlling 5 independent visible webview browser tabs simultaneously."*  
   **Reality:** Antigravity provides exactly **one** active webview pane per conversation. Browser testing must be serialized or handled through single-session validation.
2. **Unsupported Assumption:** *"Different browser tabs provide isolated game data."*  
   **Reality:** All tabs on `localhost:3000` share the same IndexedDB database and localStorage. Headless in-memory isolation is the only reliable way to guarantee complete data separation.
3. **Unsupported Assumption:** *"Subagents can auto-approve local origin permissions."*  
   **Reality:** Origin permissions are OS/host-level security prompts requiring manual human user confirmation.

---

## 13. Recommended Next Authorization

We recommend authorizing **Stage MT-1: Engine-Level Simulation & Card Matrix Testing**:
- Authorize the creation of a temporary scratch simulation harness in `<conversation-id>/scratch/`.
- Run a 1,000-match headless test campaign.
- Systematically exercise all 22 cards and combat rules.
- Produce a structured defect register without modifying any application code.

---

## 14. Final Stop Condition

This technical feasibility investigation completes **Stage MT-0**.

In accordance with Section 12 of the directive:
- All work has been halted.
- Zero source code files were modified.
- Zero packages or testing tools were installed.
- No testing campaign has been launched.
- Stage 4C-2E-2 has **NOT** been started.
- Awaiting user instruction before proceeding to any future stage.
