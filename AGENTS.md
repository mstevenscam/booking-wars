# BOOKING WARS — AGENT OPERATING DIRECTIVE & MANDATORY PROTOCOL

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Authoritative Protocol:** [MULTI_AGENT_ENGINEERING_PROTOCOL.md](./MULTI_AGENT_ENGINEERING_PROTOCOL.md)

---

## 1. MANDATORY PROTOCOL ADHERENCE

`MULTI_AGENT_ENGINEERING_PROTOCOL.md` is the canonical, permanent engineering standard for this project.

- **Pre-Task Requirement:** Every Lead Agent (AG) and every invoked subagent MUST read and strictly adhere to `MULTI_AGENT_ENGINEERING_PROTOCOL.md` before performing any project task.
- **Lead Agent Accountability:** The Lead Agent coordinates all subagents, assigns explicit specialist roles, enforces strict file ownership, resolves conflicts, and remains solely accountable for final integration and delivery.

---

## 2. FILE OWNERSHIP & CONFLICT PREVENTION

- **No Concurrent Edits:** Two agents must NEVER modify the same file at the same time.
- **Exclusive Ownership:** Every implementation task modifying code must have a single assigned specialist owner.
- **Serialized Shared Interfaces:** Shared bridge files (e.g., `matchBridge.ts`, `types.ts`) must either be updated by the Lead Agent first or modified sequentially.
- **Read-Only Parallelism:** Concurrency is strictly limited to read-only investigations, research, and audits.

---

## 3. INDEPENDENT QA MANDATE

- **Genuine Independence:** The QA & Audit Specialist must operate with read-only tools and evaluate work with true independence.
- **Defect Rejection Authority:** QA is explicitly authorized and required to challenge implementation claims, identify edge-case failures, and reject incomplete or non-compliant work.
- **No Rubber-Stamping:** Lead agents must never instruct QA to automatically approve work. Defects must be recorded, remediated, and independently re-tested before progression.

---

## 4. LIFECYCLE & VERIFICATION GATES

Every development task must follow the mandatory lifecycle sequence defined in the protocol:
1. **Stage 0 Baseline & Pre-Work Backup:** Verify workspace, record baseline test and suite counts, and create a timestamped physical backup in `/tmp/` before touching any code.
2. **Implementation Planning:** Create an explicit, consolidated implementation plan with file ownership and regression test designs before writing changes.
3. **Behavioral Regression Tests:** Author tests that execute and verify real state transitions, persistence lifecycles, and viewport bounds.
4. **Comprehensive Verification Gate:** Every delivery must pass all gates:
   - Full test suite execution (zero regressions, 100% pass rate).
   - TypeScript compilation check (`npx tsc --noEmit` exits with 0 errors).
   - Production bundle build (`npm run build` succeeds).
   - Visual and interaction verification (live browser check or headless execution).
5. **Post-Work Backup & Final Report:** Create a post-work backup in `/tmp/` and publish a detailed Markdown report artifact.

---

## 5. RIGOROUS EVIDENCE & REPORTING STANDARDS

All reports and communications must distinguish verified execution from assumptions:
- **Actual Execution vs Assumptions:** Clearly state what was physically executed and measured versus what is assumed or inferred.
- **Unacceptable Verification Proofs:** The following do NOT constitute proof of functional behavior:
  - Static source code or string inspection.
  - CSS class name existence in JSX without style/computed evaluation.
  - Trivial mock-only tests that bypass production code paths.
  - Static SSR markup rendering without handler execution.
  - Merely reporting that a local development server process is running.

---

## 6. STRICT BOUNDARIES & EXPLICIT AUTHORIZATION REQUIRED

The following actions are STRICTLY PROHIBITED without prior, explicit user authorization:
1. **Scope Expansion:** Modifying files, features, or behaviors outside the specific authorized scope.
2. **Core Game Engine Mutation:** Breaking pure TypeScript isolation in `src/engine/` or importing UI/DOM/storage dependencies into the engine.
3. **Card Scans & Artwork Binaries:** Modifying, deleting, compressing, or replacing original card scans, Photoshop templates, or asset binaries in `public/` or IndexedDB.
4. **Database & Storage Alterations:** Clearing, resetting, or dropping IndexedDB stores (`archive_records`, `archive_binaries`, `derived_thumbnails`, `playable_definitions`) or altering user saved decks.
5. **External Services & Telemetry:** Enabling Google Drive sync, external APIs, or network telemetry.
6. **Dependencies & Packages:** Installing, upgrading, or removing npm packages from `package.json`.
7. **Version Control:** Initializing Git or introducing GitHub harness changes.
8. **Visual & Design Language:** Altering the established physical tabletop, sandstone chassis, warm brass diorama aesthetic, or card presentation without an authorized redesign stage.
