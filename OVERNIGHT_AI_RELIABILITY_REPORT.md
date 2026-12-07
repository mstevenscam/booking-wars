# OVERNIGHT AI RELIABILITY REPORT (Work Package F)

## Scope & Files Audited
Audited `src/ui/archive/aiDeckBuilder.ts` and `src/ui/archive/aiOpponent.ts` across all 6 canonical `AIDifficulty` tiers (`FIRST_YEAR`, `WORK_STUDY`, `TECHNOLOGIST`, `COORDINATOR`, `DEPARTMENT_HEAD`, `THESIS_DEFENCE`) and executed 1,000 full matches + 360 standalone deck-construction checks in `src/engine/tests/overnight_stress_simulation.test.ts`. **Zero production AI files required modification.**

## 1. AI Deck Construction Verification (`aiDeckBuilder.constructDeck`)
- Tested **60 deterministic seeds per tier (360 decks total)** plus **2,000 match rosters** built during the 1,000-match simulation.
- **100% (2,360 / 2,360)** succeeded and passed `validateDeck()`:
  - Exactly **30 cards** (`1` Supervisor + `29` non-Supervisors).
  - At most **2 copies** of any card ID (`1 <= quantity <= 2`).
  - All card IDs resolve to valid engine `CardDefinition` objects.
  - Reactive `ON_DAMAGE_TAKEN` cards are sorted later in the roster as designed (`hasOnDamageTakenTrigger`).

## 2. 6-Tier Runtime Reliability & Action Breakdown (1,000 Simulated Matches vs P1 Fuzz Bot)
| Canonical Tier | Level | Matches | Completed | Stuck Turns | Crashes | AI Wins vs Fuzz Bot | AI Turns | Total AI Actions | Actions / Turn (Mean / Med / Max) | Characters | Equipment | Policies | Incidents | Attacks | Queue Submissions | Pending Decisions Resolved |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|
| `FIRST_YEAR` | 1 | 167 | 167 | **0** | **0** | 95 / 167 (56.9%) | 2,956 | 6,889 | 2.33 / 2 / 9 | 1,823 | 654 | 168 | 776 | 3,168 | 252 | 857 |
| `WORK_STUDY` | 2 | 167 | 167 | **0** | **0** | 159 / 167 (95.2%) | 1,668 | 5,500 | 3.30 / 3 / 10 | 1,591 | 335 | 78 | 387 | 2,941 | 135 | 512 |
| `TECHNOLOGIST` | 3 | 167 | 167 | **0** | **0** | 153 / 167 (91.6%) | 1,798 | 5,473 | 3.04 / 3 / 9 | 1,369 | 467 | 138 | 450 | 2,757 | 227 | 620 |
| `COORDINATOR` | 4 | 167 | 167 | **0** | **0** | 149 / 167 (89.2%) | 1,946 | 5,587 | 2.87 / 3 / 10 | 1,403 | 662 | 111 | 399 | 2,732 | 228 | 541 |
| `DEPARTMENT_HEAD` | 5 | 166 | 166 | **0** | **0** | 143 / 166 (86.1%) | 1,869 | 5,547 | 2.97 / 3 / 10 | 1,586 | 164 | 93 | 633 | 2,817 | 190 | 729 |
| `THESIS_DEFENCE` | 6 | 166 | 166 | **0** | **0** | 164 / 166 (98.8%) | 1,599 | 5,155 | 3.22 / 3 / 9 | 1,438 | 241 | 135 | 321 | 2,655 | 276 | 463 |
| **Total** | — | **1,000** | **1,000** | **0** | **0** | **863 / 1,000 (86.3%)** | **11,836** | **34,151** | — | **9,210** | **2,523** | **723** | **2,966** | **17,070** | **1,308** | **3,722** |

## 3. Decision & Fallback Path Audit
- **`SHIFT_START` arrival decisions:** `executeAIOpponentTurn` (`aiOpponent.ts:1061-1092`) loops up to 15 cycles while `currentPhase === 'SHIFT_START'`, resolving any queue-arrival `ABILITY_TARGET_SELECTION`, `EQUIPMENT_ATTACHMENT_SELECTION`, or `CAPACITY_TRIAGE` via `resolvePendingDecisionIfNeeded()` before advancing to `OPERATIONAL_ACTION`.
- **Target heuristics (`resolvePendingDecisionIfNeeded`):**
  - Queue disruption (`QUEUE_TICKET`): prioritizes opposing tickets with fewest `remainingTurns`.
  - Healing (`HEAL_STAMINA` / `HEAL_MORALE` / friendly filter): selects friendly character with largest stamina deficit, falling back to friendly Supervisor or first valid friendly character.
  - Silence (`SILENCE_CHARACTER` / enemy filter): selects highest-efficiency (then highest-stamina) enemy character.
  - Equipment attachment (`EQUIPMENT_ATTACHMENT_SELECTION`): selects highest-stamina eligible friendly host.
  - Capacity Triage (`CAPACITY_TRIAGE` at 10 occupied bays): prefers `REROUTE_TO_HAND`, then `RETIRE_EXISTING` on lowest `efficiency + stamina` friendly unit, then `DISCARD_TO_BREAKROOM`. Explicitly verified in `overnight_stress_simulation.test.ts` test 5.
- **Incident pre-scoring (`scoreIncidentBenefit`):** Returns `score: 0` when required targets (enemy queue tickets, injured friendly units for heals, enemy equipment for `DESTROY_EQUIPMENT`, or enemy characters for offensive incidents) are absent, preventing wasted casts or unresolvable target prompts.
- **Bounded loop & graceful turn termination:** `MAX_AI_ACTIONS_PER_TURN = 15` prevents infinite loops; if an action attempt returns `false` or no further action is legal, the AI cleanly calls `controller.advancePhase()` to pass turn through `CLOCK_OUT` to Player 1 (`11,836 / 11,836` AI turns ended cleanly).
