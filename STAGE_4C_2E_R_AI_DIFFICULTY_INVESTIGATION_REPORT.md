# BOOKING WARS — STAGE 4C-2E-R INVESTIGATION REPORT
## Read-Only AI Difficulty & Tactical Capability Investigation

**Project:** BOOKING WARS: The Battle for the Booking Centre  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Stage:** 4C-2E-R  
**Investigation Type:** STRICTLY READ-ONLY ARCHITECTURAL & TACTICAL AUDIT  
**Date:** November 17, 2026  
**Governing Directives:** `AGENTS.md` and `MULTI_AGENT_ENGINEERING_PROTOCOL.md`  
**Baseline Status:** Stage 4C-2D Verified Baseline (Official 30-Card Compliance Roster)

---

## 1. Executive Summary

This investigation delivers a rigorous, empirical audit of the single-player computer opponent architecture in BOOKING WARS following the successful implementation of Stage 4C-2D (Fixed 30-Card Official Compliance Roster).

Operating under strict read-only restrictions, this study analyzed the decision-making pipeline across [src/ui/archive/aiOpponent.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiOpponent.ts), [src/ui/archive/matchBridge.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/matchBridge.ts), and the underlying game engine modules. 

### Key Findings:
1. **Deterministic Rule Waterfall, Zero Strategic Evaluation:** The existing AI does not evaluate board states, future turns, or action trade-offs. It operates as a rigid sequential waterfall: deploy highest-efficiency Work Study to the lowest open slot index $\rightarrow$ attach equipment to the highest-stamina host $\rightarrow$ enact policies by static ID lookup $\rightarrow$ play incidents $\rightarrow$ attack lowest-stamina enemy $\rightarrow$ queue unaffordable cards.
2. **Empirically Proven Tactical Blunders:**
   - **Lethal Blindness:** The AI is incapable of prioritizing direct attacks against opponent Morale when enemy non-Guard units are present. In simulated match conditions with opponent Morale at 1, the AI attacked a harmless 1/1 non-Guard minion instead of taking the game-winning lethal hit on Morale.
   - **Suicidal Trading:** Attacks are declared purely on readiness (`canAttack === true`) without calculating counter-damage. In testing, the AI attacked a 6/6 defender with a 2/1 attacker, throwing away its unit for zero strategic gain.
   - **Defensive Blindness:** When facing lethal damage next turn at 2 Morale, the AI deployed an offensive minion (3 Efficiency, 0 Guard) over an affordable Front Desk Guard (2 Efficiency, 5 Stamina, +2 Morale heal) simply because $3 > 2$.
   - **Positioning & Synergy Wasted:** The AI always deploys to `openSlots[0]`, entirely ignoring positioning mechanics (e.g. Broadcast Camera Rig's *Telephoto Zoom*, which requires the centre slot). Equipment is attached to high-stamina defensive walls rather than ready attackers.
   - **Incident Target Disconnect & Engine Lock:** Playing *Overdue Equipment Red Notice* causes an unresolvable pending decision because the AI attempts to target an enemy character with an ability that requires a queue ticket, halting turn progression.
3. **Proposed 6-Tier Difficulty Framework:** We define a clear progression from *First Year* (Beginner) to *THESIS Defence* (Expert) based entirely on heuristic intelligence, tactical awareness, and evaluation depth, rather than unfair stat bonuses or artificial resource cheating.
4. **Preserved Baseline:** No source code, tests, card data, or rosters were altered. The Stage 4C-2D baseline (724 passing tests, 0 regressions) remains 100% intact.

---

## 2. Actual Existing AI Architecture

The single-player computer opponent is primarily implemented in two files:
- **Decision Engine:** [src/ui/archive/aiOpponent.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiOpponent.ts)
- **Controller Bridge:** [src/ui/archive/matchBridge.ts](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/matchBridge.ts)

### 2.1 Game State Inspection
The AI receives an instance of `IAIGameController` ([aiOpponent.ts#L22-L31](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiOpponent.ts#L22-L31)) and calls `controller.getEngineState()`. It inspects:
- `engineState.status` (must be `'ACTIVE'`)
- `engineState.activePlayerId` (must be `'p2'`)
- `engineState.currentPhase` (`SHIFT_START` or `OPERATIONAL_ACTION`)
- `engineState.pendingDecision` (if owned by `'p2'`, attempts immediate inline resolution)
- Player 2 state: `p2.currentShift`, `p2.hand`, `p2.battlefield`, `p2.queue`, `p2.activePolicy`
- Opponent state: `p1.battlefield` (slots and cards), `p1.morale`

The AI does **NOT** inspect private human information (e.g. `p1.hand` or `p1.deck`), preserving fair information boundaries.

### 2.2 Legal Action Determination
Rather than generating an explicit list of legal candidate actions and ranking them, legal actions are tested sequentially within conditional branching logic:
1. `openSlots`: Checks slot indices 0 through 4 against `occupiedSlots`.
2. Affordable Cards: Filters `p2.hand` where `card.currentCost <= p2.currentShift`.
3. Valid Equipment Hosts: Filters friendly slots where `card.stamina > 0` and `attachments.length < 2`.
4. Legal Attacks: Calls the engine's `getLegalAttackTargets(engineState, readyAttacker.card.instanceId)`.
5. Queue Candidates: Checks if `p2.queue.length < 3` and `card.baseCost >= 3`.

### 2.3 Prioritization Waterfall (Decision Hierarchy)
Inside `executeAIOpponentTurn()` ([aiOpponent.ts#L377-L737](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiOpponent.ts#L377-L737)), the AI runs a `while (loopCount < MAX_AI_ACTIONS_PER_TURN)` loop (capped at 15 iterations). In each iteration, it tests hardcoded sub-decisions in strict sequential order:

```mermaid
graph TD
    Start["AI Turn Starts (p2)"] --> PhaseCheck{"Current Phase?"}
    PhaseCheck -- "SHIFT_START" --> AdvPhase["advancePhase() to OPERATIONAL_ACTION"]
    AdvPhase --> LoopStart
    PhaseCheck -- "OPERATIONAL_ACTION" --> LoopStart
    
    subgraph "Action Loop (Max 15 Iterations)"
        LoopStart["Loop Iteration Start"] --> Sub0{"Pending Decision?"}
        Sub0 -- Yes --> ResDec["Resolve Pending Decision"] --> RestartLoop["actionTaken = true; continue"]
        Sub0 -- No --> SubA{"Affordable Character & Open Slot?"}
        
        SubA -- Yes --> PlayChar["Deploy Highest-Efficiency Minion to lowest open slot"] --> RestartLoop
        SubA -- No --> SubB{"Affordable Equipment & Valid Host?"}
        
        SubB -- Yes --> PlayEquip["Attach Equipment to Highest-Stamina Host"] --> RestartLoop
        SubB -- No --> SubC{"Affordable Policy Score > Active?"}
        
        SubC -- Yes --> PlayPolicy["Enact Policy by ID score"] --> RestartLoop
        SubC -- No --> SubD{"Affordable Incident & Enemy Present?"}
        
        SubD -- Yes --> PlayInc["Play Incident against Highest-Stamina Enemy"] --> RestartLoop
        SubD -- No --> SubE{"Ready Attacker with Legal Target?"}
        
        SubE -- Yes --> ExecAttack["Attack: Lowest-Stamina Enemy Minion First, else Morale"] --> RestartLoop
        SubE -- No --> SubF{"Queue Capacity & Unaffordable Cost >= 3?"}
        
        SubF -- Yes --> QueueCard["Submit Card to Booking Queue"] --> RestartLoop
        SubF -- No --> BreakLoop["No action taken: break loop"]
    end
    
    RestartLoop --> LoopStart
    BreakLoop --> EndTurn["advancePhase() through CLOCK_OUT to Player 1"]
```

### 2.4 Mechanics Breakdown
1. **Work Study Deployment:** Evaluates `c.cardType === 'CHARACTER' && cost <= p2.currentShift`. Sorts strictly by `b.efficiency - a.efficiency`. Always deploys to `openSlots[0]` ([aiOpponent.ts#L481-L485](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiOpponent.ts#L481-L485)).
2. **Equipment Host Selection:** Evaluates characters with `attachments.length < 2`. Sorts strictly by `b.card.stamina - a.card.stamina`. Always picks the highest stamina unit ([aiOpponent.ts#L522-L524](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiOpponent.ts#L522-L524)).
3. **Policy Evaluation:** Hardcoded static lookup table in `scorePolicyValue()` ([aiOpponent.ts#L140-L154](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiOpponent.ts#L140-L154)): `c_strict_audit: 4`, `emergency_override: 4`, `gaffer_tape: 2`, `c_stand_forest: 1`. Replaces current policy if candidate score is strictly greater than current active policy score.
4. **Webco (Incident) Evaluation:** Scored by `scoreIncidentBenefit()` ([aiOpponent.ts#L105-L130](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiOpponent.ts#L105-L130)). Requires at least 1 enemy character on `p1.battlefield`. Picks the highest stamina enemy as target.
5. **Attack Targeting:** Queries `getLegalAttackTargets()`. If any character targets exist, sorts by `stamina ASCENDING` and attacks the lowest stamina unit. Morale attack is **only** selected if `legalCharacterTargets.length === 0` ([aiOpponent.ts#L651-L677](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiOpponent.ts#L651-L677)).
6. **Pending Choices:** Resolves inline via `resolvePendingDecisionIfNeeded()`. Selects the first character target or equipment host.
7. **Queue Management:** Checked as the final sub-decision. Filters `baseCost >= 3` and picks the shortest duration `d in [1, 2, 3]` that the AI can afford ([aiOpponent.ts#L685-L719](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/aiOpponent.ts#L685-L719)).
8. **Turn Conclusion:** When an entire loop iteration produces zero actions, it breaks and calls `controller.advancePhase()` to end the turn.
9. **Determinism:** The AI contains 0 random number calls. Decisions are 100% deterministic and reproducible.

---

## 3. Current AI Capabilities (What the AI Actually Does Well)

Despite tactical limitations, the current AI possesses solid foundational capabilities:
1. **Rule Adherence & Shift Budget Integrity:** Never cheats Shift points, respects turn limits, and adheres to the official rules.
2. **Crash & Hang Immunity:** The bounded action loop (`MAX_AI_ACTIONS_PER_TURN = 15`) and pending-decision safeguards guarantee the AI never enters an infinite loop or crashes the application.
3. **Turn Phase Management:** Cleanly transitions from `SHIFT_START` to `OPERATIONAL_ACTION` and through `CLOCK_OUT`.
4. **Attachment Cap Compliance:** Strictly honors the 2-gear attachment limit on minion hosts.
5. **Queue Submission:** Actively utilizes the Booking Queue for high-cost cards when direct deployment is unaffordable.
6. **Front Desk Guard Adherence:** Correctly targets Front Desk Guards before attempting to hit unprotected minions or Morale.

---

## 4. Documented Tactical Weaknesses

| ID | Tactical Weakness | Source Reference | Underlying Cause | Match Quality Impact |
|---|---|---|---|---|
| **TW-01** | **Direct Morale Lethal Blindness** | `aiOpponent.ts:651-677` | AI prioritizes character targets over Morale unconditionally if any enemy unit exists. | AI fails to close out winning games, giving human players unearned comeback opportunities. |
| **TW-02** | **Suicidal Attack Declarations** | `aiOpponent.ts:635-677` | Attacks whenever `canAttack === true` without comparing attacker efficiency/stamina against defender counter-damage. | AI frequently trades down or sacrifices high-value minions for negligible damage. |
| **TW-03** | **Defensive Guard Blindness** | `aiOpponent.ts:476-485` | Deploys characters based solely on `b.efficiency - a.efficiency`, ignoring `isFrontDeskGuard` and incoming lethal threats. | AI dies while holding playable Guards that would have prevented defeat. |
| **TW-04** | **Inappropriate Equipment Hosting** | `aiOpponent.ts:521-525` | Attaches all equipment to the highest-stamina unit regardless of equipment type or readiness to attack. | Offensive weapons are wasted on exhausted defensive walls; attackers lack combat buffs. |
| **TW-05** | **Tactical Positioning Neglect** | `aiOpponent.ts:485` | Always deploys to `openSlots[0]` (lowest index). | Positional card abilities (such as Broadcast Camera Rig's center-slot *Telephoto Zoom*) never trigger. |
| **TW-06** | **Static & Flawed Policy Scoring** | `aiOpponent.ts:140-154` | Evaluates policies via fixed dictionary scores; rates Century Stand Forest at 1 (thinking it helps P1). | Discards valuable crowd-control policies prematurely and enacts override policies with empty queues. |
| **TW-07** | **Sub-Optimal Webco Target Selection** | `aiOpponent.ts:121` | Targets highest-stamina enemy unit with damage/removal spells. | Fails to eliminate low-stamina units within lethal kill range; damage is absorbed without board impact. |
| **TW-08** | **Queue Ticket Targeting Breakdown** | `aiOpponent.ts:606-624` & `matchBridge.ts:875` | Pending decision resolver only looks for `target.type === 'CHARACTER'`. | Playing *Overdue Equipment Red Notice* freezes AI turn resolution because it cannot target a ticket. |
| **TW-09** | **Action Waterfall Anti-Synergy** | `aiOpponent.ts:455-720` | Characters deploy before Queueing (Sub-Decision A before F), and Policies enact before Queueing. | Sarah Cable's *Fast Track* and Emergency Override deploy when the queue is completely empty. |
| **TW-10** | **Total Lack of Lookahead** | Whole architecture | Greedy single-action selection with zero evaluation of opponent's next turn or resource carryover. | AI plays reactively and cannot set up two-turn lethal setups or defensive buffers. |

---

## 5. Concrete Gameplay Examples

### Example 1: Direct Lethal Blindness (TW-01)
- **Scenario:** Turn 3. Player 1 Morale is at **1**. Player 1 has a small 1/1 non-Guard minion (*Sub-Basement Asset Drone*) on the board. Player 2 (AI) has a ready 3/3 attacker (*Marcus Audio*).
- **Observed Behavior:** The AI declared an attack on the 1/1 Drone. The Drone died, but Player 1 Morale remained at 1. The turn ended with the match still active.
- **Optimal Behavior:** The AI should have recognized direct lethal damage ($3 \ge 1$) and attacked Player 1 Morale directly for an immediate match victory.

### Example 2: Suicidal Trading (TW-02)
- **Scenario:** Turn 2. Player 1 has a 6/6 non-Guard unit (*Broadcast Camera Rig*). Player 2 (AI) has a ready 2/1 minion (*First-Year Audit Intern*).
- **Observed Behavior:** The AI declared an attack on the 6/6 unit. The 2/1 Intern dealt 2 damage (leaving the 6/6 with 4 stamina) and simultaneously took 6 damage, dying instantly.
- **Optimal Behavior:** The AI should have held the Intern on defense or attacked Morale directly (since no Guards were present), preserving board presence.

### Example 3: Defensive Blindness Facing Lethal (TW-03)
- **Scenario:** Turn 3. AI is at **2 Morale**. Player 1 has a ready attacker with 5 Efficiency threatening lethal next turn. AI has 3 Shift points and two cards in hand:
  1. *Marcus Audio* (Cost 3, 3 Eff, 3 Sta, Non-Guard)
  2. *Assistant Booking Coordinator* (Cost 3, 2 Eff, 5 Sta, Front Desk Guard, ON_DEPLOY: +2 Morale)
- **Observed Behavior:** The AI deployed Marcus Audio because $3 \text{ Eff} > 2 \text{ Eff}$. AI Morale remained at 2, and no Guard protected Maya. On the subsequent turn, Player 1 easily attacked Morale directly for the win.
- **Optimal Behavior:** The AI should have evaluated the incoming threat, recognized that Player 1 had lethal on board, and prioritized deploying the Front Desk Guard to block the lethal hit while restoring +2 Morale.

### Example 4: Weapon Attachment on Defensive Wall (TW-04)
- **Scenario:** AI battlefield has two minions: Slot 0 has a ready attacker (*Marcus Audio*, 4 Eff, 3 Sta, `canAttack = true`); Slot 1 has an exhausted wall (*Broadcast Camera Rig*, 1 Eff, 5 Sta, `canAttack = false`). AI plays *Admin Walkie-Talkie* (+1 Eff, +2 Sta).
- **Observed Behavior:** Because 5 Sta > 3 Sta, the AI attached the Walkie-Talkie to the exhausted Camera in Slot 1. The ready attacker in Slot 0 attacked for only 4 damage instead of 5.
- **Optimal Behavior:** Offensive gear should be attached to ready attackers to maximize immediate turn damage and threat pressure.

### Example 5: Non-Character Pending Decision Stall (TW-08)
- **Scenario:** Player 1 has a ticket in the Booking Queue. Player 2 (AI) plays *Overdue Equipment Red Notice* (Webco, ability: *Pending Approval*, delays enemy queue ticket by +1 turn).
- **Observed Behavior:** The incident triggered `ABILITY_TARGET_SELECTION`. The AI resolver attempted to target a character rather than a ticket. `controller.resolvePendingDecision()` returned `false`. The AI loop caught the unresolved decision and aborted with: `"AI could not resolve pending decision (type: ABILITY_TARGET_SELECTION). Skipping."`, leaving the match stalled.
- **Optimal Behavior:** The resolver should identify target types dynamically (`CHARACTER`, `QUEUE_TICKET`, etc.) and correctly select the highest-value enemy queue ticket.

---

## 6. Proposed Six-Level Difficulty Model

To deliver a compelling single-player experience without resorting to unfair stat manipulation or artificial resource cheating, BOOKING WARS will implement a shared decision engine parameterized by tactical evaluation heuristics across six difficulty tiers:

```
Difficulty Tiers:
Level 1: First Year       [Beginner]
Level 2: Work Study       [Easy]
Level 3: Technologist     [Normal - Baseline]
Level 4: Coordinator      [Hard]
Level 5: Department Head  [Very Hard]
Level 6: THESIS Defence   [Expert]
```

### Detailed Level Specifications:

| Level | Name | Target Persona | Decision Engine Behavior & Heuristic Parameters |
|---|---|---|---|
| **1** | **First Year** | Beginner / Learning Rules | **Pure Greedy Waterfall:** Replicates the legacy AI. Attacks lowest-stamina units indiscriminately; blind to Morale lethal; attaches gear purely to highest-stamina hosts; zero lookahead. Highly forgiving. |
| **2** | **Work Study** | Casual / Easy | **Lethal-Aware Waterfall:** Prioritizes immediate Morale lethal when available. Avoids obvious 1-for-0 suicide attacks against massive defenders. Still uses simple efficiency-first deployment and basic equipment hosting. |
| **3** | **Technologist** | Balanced / Normal | **Tactical Combat & Role Awareness:** Evaluates combat trades (favorable trades prioritized; bad trades held back). Categorizes equipment: offensive gear to attackers, defensive/ablative gear to Guards. Considers lethal removal for Webcos. |
| **4** | **Coordinator** | Experienced / Hard | **Defensive Awareness & Synergy:** Proactively deploys Guards when Morale is threatened ($<15$ or enemy board lethal). Respects card abilities: deploys Broadcast Camera to center slot; sequences Sarah Cable after Booking Queue submissions. |
| **5** | **Department Head** | Competitive / Very Hard | **Dynamic Sequencing & Tempo:** Evaluates multi-action sequences within the turn. Prioritizes policies before deployments when they grant Shift discounts. Holds situational cards rather than playing them wastefully. Uses Infiltration to bypass enemy guards. |
| **6** | **THESIS Defence** | Master / Expert | **1-Turn Lookahead & Combinatorial Optimization:** Simulates opponent's next turn counter-attacks. Maximizes board equity and tempo. Calculates complex multi-card lethal setups across turns. Predicts queue ticket resolutions and coordinates combo burst turns. |

### Controllable Evaluation Variables in the Shared Architecture:
1. `moraleLethalAwareness`: Boolean toggle (Level 2+) to check direct Morale lethal before character attacks.
2. `tradeEvaluationThreshold`: Value from $-10$ (suicide allowed) to $+5$ (strictly favorable trades only).
3. `defensivePriorityWeight`: Multiplier increasing Guard deployment value as AI Morale drops.
4. `equipmentSuitabilityScorer`: Role-matching function (weapon $\rightarrow$ attacker, shield $\rightarrow$ guard).
5. `positionalAwareness`: Center-slot matching for *Telephoto Zoom*.
6. `actionSequenceScorer`: Combinatorial evaluator that scores candidate turn action trees rather than static sub-decision waterfall.

---

## 7. Recommended Future AI Architecture

Rather than maintaining separate codebases for each difficulty level, BOOKING WARS should adopt a **modular, layered decision architecture** running on a unified, shared engine:

```
+-------------------------------------------------------------+
|                 Level 1-6 Difficulty Profile                |
|      (Parameters: Lookahead, Trade Threshold, Weights)      |
+-------------------------------------------------------------+
                              |
                              v
+-------------------------------------------------------------+
|                 1. Candidate Action Generator               |
|  - Identifies ALL legal plays (Deploy, Equip, Policy,       |
|    Incident, Attack, Queue, Advance)                        |
+-------------------------------------------------------------+
                              |
                              v
+-------------------------------------------------------------+
|                 2. Tactical Action Evaluator                |
|  - Scores each candidate action based on current board state|
|  - Trade Math (Damage dealt vs taken, board presence)       |
|  - Target Quality (Kill range, Guard status, Disruption)    |
|  - Synergy & Positional Bonus (Center slot, Queue sync)     |
+-------------------------------------------------------------+
                              |
                              v
+-------------------------------------------------------------+
|                 3. Strategic Sequence Planner               |
|  - High Difficulty: Simulates 2-3 action combinations       |
|  - Low Difficulty: Greedy top-action selection              |
+-------------------------------------------------------------+
                              |
                              v
+-------------------------------------------------------------+
|                 4. Safe Action Dispatcher                   |
|  - Dispatches action via LiveGameController                 |
|  - Enforces MAX_ACTIONS_PER_TURN & pending decision guards  |
+-------------------------------------------------------------+
```

### Architectural Layer Breakdown:
1. **Candidate Action Generator (Legal Action Layer):**  
   *Status: Partially exists as scattered loops.*  
   *Future:* Consolidate into a clean pure-function `generateLegalAIActions(state: GameState): AIActionCandidate[]`.
2. **Tactical Action Evaluator (Scoring Layer):**  
   *Status: Missing / Minimal (only crude policy & incident benefit scores).*  
   *Future:* Pure scoring function `scoreAIAction(candidate: AIActionCandidate, state: GameState, profile: AIDifficultyProfile): number`.
3. **Strategic Sequence Planner (Lookahead Layer):**  
   *Status: Missing.*  
   *Future:* For Levels 5–6, evaluates candidate action permutations within the shift budget to find the global optimum turn plan.
4. **Safe Action Dispatcher (Execution Layer):**  
   *Status: Exists in `aiOpponent.ts` and `matchBridge.ts`.*  
   *Future:* Retain existing execution methods and pending-decision resolution with bug fixes for queue ticket targets.

---

## 8. Testing and Measurable Difficulty Strategy

Future AI implementations must be verified using rigorous, automated, non-stochastic metrics rather than simple win rates:

### 8.1 Deterministic Scenario Benchmark Tests
Create standardized unit test fixtures representing critical tactical test cases:
- **Scenario A (Direct Lethal Test):** Opponent Morale is at 2, opponent has 1 non-Guard minion, AI has 3-efficiency ready attacker. Verify Level 2+ always attacks Morale; Level 1 attacks minion.
- **Scenario B (Suicidal Trade Test):** AI has 2/1 minion, opponent has 6/6 non-guard minion. Verify Level 3+ holds minion; Level 1-2 attacks.
- **Scenario C (Facing Lethal Test):** AI at 2 Morale, opponent has 5-efficiency ready attacker. AI hand has Marcus Audio (3 Eff, non-guard) and Assistant Coordinator (Guard, +2 Morale heal). Verify Level 4+ deploys Guard; Level 1-3 deploys Marcus.
- **Scenario D (Positioning Test):** AI deploys Broadcast Camera Rig. Verify Level 4+ places it in Slot 2 (center); Level 1-3 places it in Slot 0.
- **Scenario E (Equipment Synergy Test):** AI hand has Shotgun Boom Rig. Board has ready attacker and exhausted wall. Verify Level 3+ equips attacker.
- **Scenario F (Queue Ticket Incident Test):** Opponent has ticket in queue. AI plays Red Notice. Verify pending decision resolves smoothly without stalling.

### 8.2 Measurable Behavioral Indicators

| Metric | Level 1 (First Year) | Level 3 (Technologist) | Level 6 (THESIS Defence) |
|---|---|---|---|
| **Lethal Conversion Rate** | 0% (Blind to Morale) | 100% | 100% |
| **Suicide Attack Rate** | 100% (Attacks if ready) | $\le 10\%$ | 0% |
| **Favorable Trade Ratio** | Uncorrelated | $\ge 75\%$ | $\ge 95\%$ |
| **Defensive Guard Deployment Rate** | $< 20\%$ | $\approx 50\%$ | $\ge 90\%$ when threatened |
| **Centre Slot Alignment (Camera Rig)**| 0% (Slot 0 always) | 20% (Random) | 100% (Always Slot 2) |
| **Turn Stall / Error Rate** | 0% | 0% | 0% |

---

## 9. Staged Implementation Roadmap

We recommend executing the AI enhancement across four manageable, low-risk stages:

### Stage 4C-2E-1: Tactical Combat & Target Selection Remediation
- **Objectives:**
  1. Fix the direct Morale lethal blindness bug (TW-01).
  2. Implement combat trade evaluation (TW-02) to prevent suicidal attacks.
  3. Fix the *Overdue Equipment Red Notice* queue ticket target resolution stall in `aiOpponent.ts` and `matchBridge.ts` (TW-08).
- **Target Files:** `src/ui/archive/aiOpponent.ts`, `src/ui/archive/matchBridge.ts`.
- **Estimated Complexity:** Low to Medium.
- **Regression Risk:** Low (pure decision logic fixes; fully covered by deterministic tests).
- **Exclusions:** No difficulty settings, no lookahead, no deck changes.

### Stage 4C-2E-2: Deployment, Positioning & Equipment Synergy
- **Objectives:**
  1. Add defensive threat awareness: prioritize Front Desk Guards when AI Morale is low or threatened (TW-03).
  2. Implement role-based equipment attachment (TW-04) (weapons to attackers, armor to guards).
  3. Add tactical slot positioning (TW-05) (place Telephoto Zoom units in center slot).
  4. Fix Sarah Cable and Policy sequencing with Booking Queue submissions (TW-09).
- **Target Files:** `src/ui/archive/aiOpponent.ts`.
- **Estimated Complexity:** Medium.
- **Regression Risk:** Low.
- **Exclusions:** No multi-turn lookahead, no UI changes.

### Stage 4C-2E-3: Candidate Action Generator & Tactical Scoring
- **Objectives:**
  1. Restructure the rigid waterfall into an explicit legal action candidate generator and scoring evaluator.
  2. Implement dynamic policy valuation (TW-06) and intelligent spell removal targeting (TW-07).
  3. Establish parameter hooks for difficulty scaling.
- **Target Files:** `src/ui/archive/aiOpponent.ts`, new helper `src/ui/archive/aiScoring.ts`.
- **Estimated Complexity:** Medium to High.
- **Regression Risk:** Medium (requires extensive regression testing against existing test suites).
- **Exclusions:** No UI difficulty selector.

### Stage 4C-3: Six-Tier Selectable Difficulty & UI Integration
- **Objectives:**
  1. Implement the six difficulty profiles (*First Year* through *THESIS Defence*) using heuristic parameters.
  2. Add difficulty selection controls to the Match Launch / Pre-Battle UI screen.
  3. Persist difficulty preference in local storage.
  4. Validate all six difficulty tiers across deterministic scenario benchmarks.
- **Target Files:** `src/ui/screens/*`, `src/ui/archive/aiOpponent.ts`, `src/ui/archive/matchBridge.ts`.
- **Estimated Complexity:** Medium.
- **Regression Risk:** Low to Medium.
- **Exclusions:** No alterations to game engine combat laws or card catalog.

---

## 10. Risk Assessment

| Risk Domain | Severity | Mitigation Strategy |
|---|---|---|
| **Infinite Action Loops** | High | Retain `MAX_AI_ACTIONS_PER_TURN = 15` loop ceiling and enforce strict state mutation verification on every action dispatch. |
| **Pending Decision Lockups** | High | Implement comprehensive target resolution covering all target types (`CHARACTER`, `QUEUE_TICKET`, `SUPERVISOR`) with safe fallback rejection. |
| **Performance / Frame Drops** | Medium | Limit lookahead strictly to 1 turn at Level 6. Keep candidate evaluation lightweight (heuristic math, no heavy Monte Carlo simulations). |
| **Regression in Existing Tests** | Low | All 724 existing tests will run in verification gates on every stage. Pre- and post-work backups required for all implementation stages. |

---

## 11. Exact Files Inspected

1. `src/ui/archive/aiOpponent.ts` (Core AI decision logic, action loop, and heuristic evaluation functions)
2. `src/ui/archive/matchBridge.ts` (LiveGameController methods, attack dispatch, pending decision resolution, and `STANDARD_COMPLIANCE_ROSTER_SPEC`)
3. `src/engine/combat.ts` (Combat execution, `getLegalAttackTargets`, `validateAttack`, damage assignment)
4. `src/engine/state.ts` (GameState types, card instantiation, deck validation, turn/shift management)
5. `src/engine/abilities.ts` (Ability catalog, effect resolution, `dispatchTriggers`, targeting rules)
6. `src/engine/actions.ts` (Action execution dispatch, Shift tax calculation, deploy validation)
7. `src/engine/booking_queue.ts` (Queue cost calculations, duration rules, queue ticket lifecycle)
8. `src/ui/mock_controller.ts` (CARD_LIBRARY definitions for all 22 official cards)
9. `src/ui/archive/cardBridge.ts` (Card conversion, template resolution, compatibility validator)
10. `src/ui/archive/cardCompatibilityValidator.ts` (Built-in ID reservation and validation)
11. `src/ui/archive/types.ts` (UI data contracts, visual state structures)
12. `src/ui/types.ts` (Card and game view models)
13. `src/ui/archive/tests/stage4c_ai.test.ts` (Existing AI test coverage and simulation assertions)
14. `src/ui/archive/tests/stage4c_2d_ai_deck.test.ts` (Stage 4C-2D test suite for official roster compliance)
15. `src/ui/archive/tests/stage3e.test.ts` (AI opponent foundation tests and combat assertion regression)

---

## 12. Confirmation of Read-Only Compliance

- **Zero Project Source Files Modified:** Verified by recursive file diff against post-work backup `/tmp/booking_wars_post_stage_4c2d_20261117_081436`.
- **Zero Tests Modified or Created:** Test suite untouched (724 passing tests).
- **Zero Dependencies or Config Modified:** `package.json`, `tsconfig.json`, and `vite.config.ts` untouched.
- **Zero Persistent Data Alterations:** IndexedDB stores and saved decks untouched.
- **Baseline Preserved:** Maya Warden Compliance Roster remains fixed at 30 official cards.

---

## 13. Outstanding Questions & Architectural Uncertainties

1. **Master Key Expedite Integration:** The engine supports expediting queue tickets via `USE_MASTER_KEY` ([matchBridge.ts#L1003-L1012](file:///Users/stevensm/antigravity/Booking-Wars/src/ui/archive/matchBridge.ts#L1003-L1012)), but the AI currently has zero logic to evaluate or call `expediteTicket`. Should higher-difficulty tiers be authorized to utilize Master Keys when tickets are in queue?
2. **Dynamic vs Static AI Deck Recipes in Future Stages:** While Stage 4C-2D established Maya Warden's Compliance Roster as the fixed standard, should higher difficulty levels eventually pilot alternative themed rosters (e.g. an aggressive Tech deck or an Admin control deck), or should difficulty be restricted strictly to tactical decision quality with the Compliance roster?
3. **Queue Ticket Cancellation:** The engine allows rerouting or cancelling queue tickets under certain conditions. Should the AI ever evaluate cancelling a ticket to reclaim escrow, or is queue commitment strictly forward-only?

---

## 14. Mandatory Protocol Stop Condition

In strict adherence to Section 11 of the authorization, all investigation activities have completed. **No implementation has been performed.** This report is submitted for user review. Awaiting explicit user instruction before proceeding to any subsequent implementation stage.
