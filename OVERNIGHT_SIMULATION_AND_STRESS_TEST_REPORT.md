# OVERNIGHT SIMULATION & STRESS TEST REPORT (Work Package C)

## Harness Overview
- **Test File:** `src/engine/tests/overnight_stress_simulation.test.ts`
- **Command:** `node --import tsx --test src/engine/tests/overnight_stress_simulation.test.ts`
- **Architecture:** Fully deterministic (`createMulberry32` seeded per match index `seed = 0xB00C0000 + matchIndex * 7919`). Uses real production `aiDeckBuilder.constructDeck()` + `cardBridge.convertBuiltInToEngineCardDefinition()` for legal 30-card official rosters, real `createInitialGameState(..., { config: 'CONFIG_D', shuffleDecks: true })`, real `LiveGameController.executeAITurn(tier)` for Player 2 across all 6 canonical AI profiles, and a seeded pseudo-random legal-action fuzz bot for Player 1.
- **Per-Action Invariant Gate:** All 10 required invariants are checked after every engine-mutating call (`playCard`, `executeAttack`, `queueCard`, `resolvePendingDecision`, `resolveTriage`, `advancePhase`, and every bot action).

## Exact Measured Results (1,000 Matches)
| Metric | Measured Value |
|---|---|
| Total simulated full matches | **1,000** (`167` × 4 tiers + `166` × 2 tiers) |
| Completed matches (`status === 'COMPLETED'`) | **1,000 / 1,000 (100.0%)** |
| Max-turn draws (cap = 80 rounds) | **0** |
| Unhandled exceptions / crashes | **0** |
| Invariant violations | **0** across **139,218** post-action invariant checks |
| Reproducible failure seeds | **None** (`0` failures) |
| Total driver actions executed | **19,820** P1 bot actions + **34,151** P2 AI actions = **53,971** actions |
| Elapsed runtime (1,000 matches) | **1,711 ms – 1,840 ms** (< 2s; well inside the `< 15s` budget) |
| Match length (rounds / `currentTurn`) | Min **5**, Median **9**, Mean **11.96**, P90 **24**, Max **31** |
| Determinism replay check | **8 / 8** sample seeds (`0, 1, 2, 3, 4, 5, 77, 500`) replay with bit-identical outcomes |

## All 10 Invariants Verified on Every Action (`139,218` checks)
1. **No negative/NaN Shift or stats:** `currentShift`, `baseShiftCapacity` (`<= 10`), `temporaryShift`, `masterKeyCount`, `fatigueCount`, `pendingEscrowRefund`, and unit `stamina`/`maxStamina`/`efficiency` finite and within legal bounds (**0** violations).
2. **No duplicate card instance IDs across zones:** Every `instanceId` across both players' `deck`, `hand`, `battlefield`, `attachments`, `breakroom`, `queue`, and `activePolicy` is globally unique (**0** violations).
3. **No card in incompatible zones:** Every card's `currentZone` matches its container, and no `CHARACTER`, `EQUIPMENT`, `INCIDENT`, or `POLICY` occupies an illegal zone (**0** violations).
4. **Battlefield slots <= 10:** `battlefield.length <= 10` with unique `slotId`s (**0** violations; max observed in random play = **9**, plus **10** in dedicated capacity triage test).
5. **Equipment per character <= 2:** `(card.attachments || []).length <= 2` (**0** violations; max observed = **2** across **965** matches with equipment).
6. **Valid Player Health:** `playerHealth` finite, `> 0` while `status === 'ACTIVE'`, `<= 30`, and synchronized with `morale` (**0** violations).
7. **No stuck turn/phase transitions:** Every driver turn advances `currentTurn` or switches `activePlayerId` or completes the match (**0** violations).
8. **No unresolved pending decisions stalling AI:** Every `ABILITY_TARGET_SELECTION`, `EQUIPMENT_ATTACHMENT_SELECTION`, and `CAPACITY_TRIAGE` decision for P2 is resolved within the AI turn (**3,722** decisions resolved, **0** stalls).
9. **Valid match-completion state:** Every completed match has non-null `result` with `winner` (`p1`/`p2`) consistent with depleted opponent `playerHealth <= 0` (**1,000 / 1,000**).
10. **Zero unhandled exceptions:** **0** thrown errors across all 1,000 matches.

## Mechanics Coverage Across the 1,000 Matches
- **Booking Queue used:** **971 / 1,000** matches
- **Equipment attached:** **965 / 1,000** matches (`maxAttachmentsSeen = 2`)
- **Policies enacted:** **904 / 1,000** matches
- **Hand cap (8 cards) reached / burn-to-Breakroom exercised:** **94 / 1,000** matches
- **Deck exhaustion / Burnout Fatigue exercised:** **75 / 1,000** matches
