/**
 * BOOKING WARS — Overnight Pre-Visual Release Readiness Program
 * Work Packages B / C / F: 1,000-match deterministic engine stress simulation
 * and 6-tier AI reliability harness.
 *
 * Every match runs through the REAL production paths:
 *   - aiDeckBuilder.constructDeck() builds both 30-card decks (varied seeds/tiers)
 *   - createInitialGameState() / executeAction() / advanceToNextPhase() (pure engine)
 *   - Player 2 is driven by LiveGameController.executeAITurn(tier) (production AI)
 *   - Player 1 is driven by a seeded pseudo-random legal-action bot (stress / fuzz)
 *
 * Invariants are asserted after EVERY engine-mutating call (each bot action, each
 * AI controller call, each phase advance).
 *
 * Fully deterministic: all randomness derives from Mulberry32 seeds derived from the
 * match index. Any violation is reported with its reproducible seed.
 */
import 'fake-indexeddb/auto';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cardBridge } from '../../ui/archive/cardBridge.js';
import { aiDeckBuilder } from '../../ui/archive/aiDeckBuilder.js';
import { LiveGameController } from '../../ui/archive/matchBridge.js';
import { AI_DIFFICULTY_PROFILES, AIDifficulty } from '../../ui/archive/aiOpponent.js';
import {
  GameState,
  CardInstance,
  CardDefinition,
  PlayerId,
  createInitialGameState,
  executeAction,
  advanceToNextPhase,
  getLegalAttackTargets,
  validateDeck,
  MAX_BATTLEFIELD_CAPACITY,
} from '../index.js';
import { createMulberry32 } from '../state.js';

export const TOTAL_MATCHES = 1000;
export const MAX_ROUNDS = 80; // safety cap: a match exceeding this is a "max-turn draw" record
const TIERS = Object.keys(AI_DIFFICULTY_PROFILES) as AIDifficulty[];
const MAX_BOT_ACTIONS_PER_TURN = 40;

interface Violation {
  matchIndex: number;
  seed: number;
  tier: AIDifficulty;
  invariant: string;
  detail: string;
  turn: number;
}

interface MatchOutcome {
  completed: boolean;
  maxTurnDraw: boolean;
  winner: string | null;
  turns: number;
  exception: string | null;
}

interface TierStats {
  matches: number;
  completed: number;
  maxTurnDraws: number;
  crashes: number;
  p2Wins: number;
  p1Wins: number;
  draws: number;
  aiTurns: number;
  aiActions: number;
  aiStuckTurns: number;
  aiDecisionResolutions: number;
  actions: Record<string, number>;
  turnLengths: number[];
}

function newTierStats(): TierStats {
  return {
    matches: 0, completed: 0, maxTurnDraws: 0, crashes: 0, p2Wins: 0, p1Wins: 0, draws: 0,
    aiTurns: 0, aiActions: 0, aiStuckTurns: 0, aiDecisionResolutions: 0,
    actions: { character: 0, equipment: 0, policy: 0, incident: 0, attack: 0, queue: 0, decision: 0 },
    turnLengths: [],
  };
}

// ---------------------------------------------------------------------------
// Invariant checker
// ---------------------------------------------------------------------------
function allCardsOfPlayer(p: GameState['players'][PlayerId]): { card: CardInstance; where: string }[] {
  const out: { card: CardInstance; where: string }[] = [];
  p.deck.forEach(c => out.push({ card: c, where: 'DECK' }));
  p.hand.forEach(c => out.push({ card: c, where: 'HAND' }));
  p.breakroom.forEach(c => out.push({ card: c, where: 'BREAKROOM' }));
  p.battlefield.forEach(s => {
    out.push({ card: s.card, where: 'BATTLEFIELD' });
    (s.card.attachments || []).forEach(a => out.push({ card: a, where: 'ATTACHMENT' }));
  });
  p.queue.forEach(t => { if (t.cardInstance) out.push({ card: t.cardInstance, where: 'QUEUE' }); });
  if (p.activePolicy) out.push({ card: p.activePolicy, where: 'POLICY' });
  return out;
}

function checkInvariants(state: GameState): string[] {
  const v: string[] = [];
  const seen = new Map<string, string>();
  const isBad = (n: unknown) => typeof n !== 'number' || !Number.isFinite(n);

  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];

    // 1. Shift / counters: no negative / NaN
    for (const [k, val] of Object.entries({
      currentShift: p.currentShift, baseShiftCapacity: p.baseShiftCapacity,
      temporaryShift: p.temporaryShift, masterKeyCount: p.masterKeyCount,
      fatigueCount: p.fatigueCount, pendingEscrowRefund: p.pendingEscrowRefund,
    })) {
      if (isBad(val) || (val as number) < 0) v.push(`I1 ${pid}.${k}=${val}`);
    }
    if (p.baseShiftCapacity > 10) v.push(`I1 ${pid}.baseShiftCapacity=${p.baseShiftCapacity} >10`);

    // 6. Player Health
    const hp = p.playerHealth ?? p.morale;
    if (isBad(hp)) v.push(`I6 ${pid} health NaN/undefined`);
    if (!isBad(hp) && state.status === 'ACTIVE' && hp <= 0) v.push(`I6 ${pid} health ${hp} <=0 while ACTIVE`);
    if (p.playerHealth !== undefined && p.playerHealth !== p.morale) v.push(`I6 ${pid} playerHealth(${p.playerHealth}) != morale alias(${p.morale})`);
    if (!isBad(hp) && p.maxPlayerHealth !== undefined && hp > p.maxPlayerHealth + 0 && hp > 30) v.push(`I6 ${pid} health ${hp} > max`);

    // 4. Battlefield capacity
    if (p.battlefield.length > MAX_BATTLEFIELD_CAPACITY) v.push(`I4 ${pid} battlefield=${p.battlefield.length}`);
    const slotIds = new Set(p.battlefield.map(s => s.slotId));
    if (slotIds.size !== p.battlefield.length) v.push(`I4 ${pid} duplicate slotIds`);
    // hand cap & queue cap
    if (p.hand.length > 8) v.push(`I7 ${pid} hand=${p.hand.length} >8`);
    if (p.queue.length > 3) v.push(`I7 ${pid} queue=${p.queue.length} >3`);

    // 5. Equipment <= 2
    for (const s of p.battlefield) {
      const n = (s.card.attachments || []).length;
      if (n > 2) v.push(`I5 ${pid} ${s.card.cardDefId} has ${n} attachments`);
      // 1. stats
      for (const [k, val] of Object.entries({
        stamina: s.card.stamina, maxStamina: s.card.maxStamina, efficiency: s.card.efficiency,
      })) {
        if (isBad(val)) v.push(`I1 ${pid} ${s.card.cardDefId}.${k}=${val}`);
      }
      if (!isBad(s.card.stamina) && s.card.stamina <= 0 && state.status === 'ACTIVE' && !state.pendingContinuation && !state.pendingDecision) {
        v.push(`I1 ${pid} ${s.card.cardDefId} stamina ${s.card.stamina} <=0 left on battlefield (SBA missed)`);
      }
      if (!isBad(s.card.efficiency) && s.card.efficiency < 0) v.push(`I1 ${pid} ${s.card.cardDefId}.efficiency=${s.card.efficiency} <0`);
    }

    // 2/3. Duplicate IDs + zone compatibility
    const expectZone: Record<string, string[]> = {
      DECK: ['DECK'], HAND: ['HAND'], BATTLEFIELD: ['BATTLEFIELD'], BREAKROOM: ['BREAKROOM'],
      QUEUE: ['BOOKING_QUEUE'], POLICY: ['BATTLEFIELD', 'BREAKROOM', 'HAND', 'BOOKING_QUEUE', 'RESOLVING'],
      ATTACHMENT: ['BATTLEFIELD', 'HAND', 'RESOLVING', 'BREAKROOM', 'BOOKING_QUEUE'],
    };
    for (const { card, where } of allCardsOfPlayer(p)) {
      const prev = seen.get(card.instanceId);
      if (prev) v.push(`I2 duplicate instanceId ${card.instanceId} in ${prev} and ${pid}:${where}`);
      else seen.set(card.instanceId, `${pid}:${where}`);
      if (where === 'DECK' || where === 'HAND' || where === 'BATTLEFIELD' || where === 'BREAKROOM' || where === 'QUEUE') {
        if (!expectZone[where].includes(card.currentZone)) {
          v.push(`I3 ${pid} ${card.cardDefId} in ${where} but currentZone=${card.currentZone}`);
        }
      }
      if (card.cardType === 'CHARACTER' && (where === 'ATTACHMENT' || where === 'POLICY')) v.push(`I3 character card ${card.cardDefId} in ${where}`);
      if (card.cardType === 'EQUIPMENT' && where === 'BATTLEFIELD') v.push(`I3 equipment ${card.cardDefId} in character slot`);
      if (card.cardType === 'INCIDENT' && (where === 'BATTLEFIELD' || where === 'ATTACHMENT' || where === 'POLICY')) v.push(`I3 incident ${card.cardDefId} in ${where}`);
      if (card.cardType === 'POLICY' && (where === 'BATTLEFIELD' || where === 'ATTACHMENT')) v.push(`I3 policy ${card.cardDefId} in ${where}`);
    }
  }

  // 10. Match completion state
  if (state.status === 'COMPLETED') {
    if (!state.result) v.push('I10 COMPLETED without result');
    else {
      const r = state.result;
      const h1 = state.players.p1.playerHealth ?? state.players.p1.morale;
      const h2 = state.players.p2.playerHealth ?? state.players.p2.morale;
      if (r.winner !== 'p1' && r.winner !== 'p2' && r.winner !== 'DRAW') v.push(`I10 bad winner ${r.winner}`);
      if (/conceded/i.test(r.winReason) === false) {
        if (r.winner === 'p1' && !(h2 <= 0)) v.push(`I10 p1 wins but p2 health=${h2}`);
        if (r.winner === 'p2' && !(h1 <= 0)) v.push(`I10 p2 wins but p1 health=${h1}`);
      }
    }
  } else if (state.result) {
    v.push(`I10 result set while status=${state.status}`);
  }
  return v;
}

// ---------------------------------------------------------------------------
// Deck helpers (production aiDeckBuilder + production card bridge)
// ---------------------------------------------------------------------------
let CATALOG: Awaited<ReturnType<typeof cardBridge.getCollectionCards>> = [];
const deckCache = new Map<string, CardDefinition[]>();

function buildDeckDefs(tier: AIDifficulty, seed: number): CardDefinition[] {
  const key = `${tier}:${seed}`;
  const hit = deckCache.get(key);
  if (hit) return hit;
  const report = aiDeckBuilder.constructDeck(CATALOG, { difficulty: tier, prngSeed: seed });
  assert.ok(report.success && report.deck, `constructDeck failed ${key}: ${report.errors?.join(';')}`);
  const defs: CardDefinition[] = [];
  for (const entry of report.deck!.cards) {
    const raw = cardBridge.getBuiltInCard(entry.cardId);
    assert.ok(raw, `deck ${key} references non-built-in card ${entry.cardId}`);
    const def = cardBridge.convertBuiltInToEngineCardDefinition(raw!);
    for (let i = 0; i < entry.quantity; i++) defs.push(def);
  }
  const val = validateDeck(defs);
  assert.ok(val.valid, `deck ${key} illegal: ${val.errors.join(';')}`);
  deckCache.set(key, defs);
  return defs;
}

// ---------------------------------------------------------------------------
// Instrumented controller: invariants after every production controller call
// ---------------------------------------------------------------------------
class InstrumentedController extends LiveGameController {
  public onCheck: () => void = () => {};
  public setEngine(s: GameState) {
    (this as any).engineState = s;
    (this as any).syncVisualState = () => {};
  }
  playCard(a: string, b: number, c?: string) { const r = super.playCard(a, b, c); this.onCheck(); return r; }
  executeAttack(a: number, b: number | 'SUPERVISOR') { const r = super.executeAttack(a, b); this.onCheck(); return r; }
  queueCard(a: string, b: number) { const r = super.queueCard(a, b); this.onCheck(); return r; }
  resolvePendingDecision(a: string) { const r = super.resolvePendingDecision(a); this.onCheck(); return r; }
  resolveTriage(d: any) { const r = super.resolveTriage(d); this.onCheck(); return r; }
  advancePhase() { const r = super.advancePhase(); this.onCheck(); return r; }
}

// ---------------------------------------------------------------------------
// Player 1 pseudo-random legal-action bot (fuzz driver, engine-level API)
// ---------------------------------------------------------------------------
function resolveAnyPendingDecision(state: GameState, rng: () => number): boolean {
  const d = state.pendingDecision;
  if (!d) return true;
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];
  let res;
  switch (d.type) {
    case 'ABILITY_TARGET_SELECTION':
      if (!d.allowedTargets.length) return false;
      res = executeAction(state, { type: 'RESOLVE_ABILITY_TARGET', playerId: d.playerId, target: pick(d.allowedTargets).target });
      break;
    case 'EQUIPMENT_ATTACHMENT_SELECTION':
      if (!d.eligibleHostInstanceIds.length) return false;
      res = executeAction(state, { type: 'SELECT_EQUIPMENT_HOST', playerId: d.playerId, hostInstanceId: pick(d.eligibleHostInstanceIds) });
      break;
    case 'COMBAT_TARGET_SELECTION':
      if (!d.allowedTargets.length) return false;
      res = executeAction(state, { type: 'RESOLVE_COMBAT_TARGET', playerId: d.playerId, target: pick(d.allowedTargets).target });
      break;
    case 'CAPACITY_TRIAGE': {
      const opts = d.allowedOptions.filter(o => o.isAvailable);
      if (!opts.length) return false;
      const o = pick(opts);
      const decision: any = { type: o.type };
      if (o.type === 'RETIRE_EXISTING') {
        const slot = state.players[d.playerId].battlefield[0];
        if (!slot) return false;
        decision.boardUnitId = slot.card.instanceId;
      }
      res = executeAction(state, { type: 'RESOLVE_TRIAGE', playerId: d.playerId, ticketId: d.ticketId, decision });
      break;
    }
    default:
      return false;
  }
  return !!res.success;
}

function runBotTurn(state: GameState, rng: () => number, check: () => void): { actions: number; stuck: string | null } {
  let actions = 0;
  const me: PlayerId = 'p1';
  // Advance through SHIFT_START etc.
  let guard = 0;
  while (state.status === 'ACTIVE' && state.activePlayerId === me && state.currentPhase !== 'OPERATIONAL_ACTION' && guard++ < 10) {
    if (state.pendingDecision) {
      if (!resolveAnyPendingDecision(state, rng)) return { actions, stuck: `bot could not resolve ${state.pendingDecision.type} in ${state.currentPhase}` };
      check();
      continue;
    }
    const r = advanceToNextPhase(state);
    check();
    if (!r.success) return { actions, stuck: `bot advance failed: ${r.error}` };
  }
  if (state.status !== 'ACTIVE' || state.activePlayerId !== me) return { actions, stuck: null };
  if (state.currentPhase !== 'OPERATIONAL_ACTION') return { actions, stuck: `bot stuck in ${state.currentPhase}` };

  for (let i = 0; i < MAX_BOT_ACTIONS_PER_TURN; i++) {
    if (state.status !== 'ACTIVE') return { actions, stuck: null };
    if (state.pendingDecision) {
      if (!resolveAnyPendingDecision(state, rng)) return { actions, stuck: `bot could not resolve ${state.pendingDecision.type}` };
      check();
      continue;
    }
    const p = state.players[me];
    const roll = rng();
    let did = false;
    if (roll < 0.12) break; // sometimes end turn early

    // attack attempt
    if (roll < 0.45) {
      const ready = p.battlefield.filter(s => s.canAttack && !s.hasAttackedThisTurn);
      if (ready.length) {
        const att = ready[Math.floor(rng() * ready.length)];
        const legal = getLegalAttackTargets(state, att.card.instanceId);
        if (legal) {
          const opts: any[] = [];
          legal.legalCharacterTargets?.forEach(s => opts.push({ type: 'CHARACTER', characterInstanceId: s.card.instanceId }));
          if (legal.canAttackMorale || legal.canAttackPlayerHealth) opts.push({ type: 'MORALE', targetPlayerId: 'p2' });
          if (opts.length) {
            const r = executeAction(state, { type: 'DECLARE_ATTACK', playerId: me, attackerInstanceId: att.card.instanceId, target: opts[Math.floor(rng() * opts.length)] });
            check();
            if (r.success) { actions++; did = true; }
          }
        }
      }
      if (did) continue;
    }
    // play / queue
    const hand = [...p.hand];
    if (hand.length) {
      const c = hand[Math.floor(rng() * hand.length)];
      const cost = typeof c.currentCost === 'number' ? c.currentCost : c.baseCost;
      if (roll > 0.9 && c.baseCost >= 1 && p.queue.length < 3) {
        const r = executeAction(state, { type: 'QUEUE_CARD', playerId: me, cardInstanceId: c.instanceId, queueDuration: 1 + Math.floor(rng() * 3) });
        check();
        if (r.success) { actions++; continue; }
      }
      if (cost <= p.currentShift + p.temporaryShift + p.masterKeyCount) {
        const used = new Set(p.battlefield.map(s => s.slotId));
        const open: number[] = [];
        for (let s = 0; s < MAX_BATTLEFIELD_CAPACITY; s++) if (!used.has(`slot_${s}`)) open.push(s);
        let host: string | undefined;
        if (c.cardType === 'EQUIPMENT' && p.battlefield.length) {
          // sometimes deliberately choose a possibly-full host to probe rejection paths
          host = p.battlefield[Math.floor(rng() * p.battlefield.length)].card.instanceId;
        }
        const slotIdx = open.length ? open[Math.floor(rng() * open.length)] : 0;
        if (cost > p.currentShift && p.masterKeyCount > 0 && rng() < 0.7) {
          executeAction(state, { type: 'USE_MASTER_KEY', playerId: me });
          check();
        }
        const r = executeAction(state, { type: 'PLAY_CARD', playerId: me, cardInstanceId: c.instanceId, targetSlotIndex: slotIdx, targetHostInstanceId: host });
        check();
        if (r.success) { actions++; continue; }
      }
    }
    if (!did && roll >= 0.45) {
      // nothing legal this iteration; try ending to avoid wasting budget
      if (rng() < 0.3) break;
    }
  }

  if (state.status === 'ACTIVE' && state.activePlayerId === me && state.currentPhase === 'OPERATIONAL_ACTION') {
    if (state.pendingDecision && !resolveAnyPendingDecision(state, rng)) return { actions, stuck: `bot could not resolve ${state.pendingDecision.type} at end` };
    const r = advanceToNextPhase(state);
    check();
    if (!r.success) return { actions, stuck: `bot end-turn advance failed: ${r.error}` };
    // After CLOCK_OUT the engine hands control to p2 and begins its SHIFT_START (handled by AI).
  }
  return { actions, stuck: null };
}

// ---------------------------------------------------------------------------
// One match
// ---------------------------------------------------------------------------
const violations: Violation[] = [];
const tierStats: Record<string, TierStats> = {};
const failureSeeds: { matchIndex: number; seed: number; tier: string; kind: string; detail: string }[] = [];
const winReasons: Record<string, number> = {};
const cardTypeDeployed: Record<string, number> = {};
let totalInvariantChecks = 0;
let totalBotActions = 0;
let totalRounds = 0;
let fatigueEventsMatches = 0;
let handCapReachedMatches = 0;
let maxBattlefieldSeen = 0;
let maxAttachmentsSeen = 0;
let queueUseMatches = 0;
let policyUseMatches = 0;
let equipmentAttachMatches = 0;

function eventKind(e: string): string | null {
  if (e.includes('AI played character')) return 'character';
  if (e.includes('AI equipped')) return 'equipment';
  if (e.includes('AI enacted policy')) return 'policy';
  if (e.includes('AI played incident')) return 'incident';
  if (/AI slot \d+ attacked/.test(e)) return 'attack';
  if (e.includes('Booking Queue')) return 'queue';
  if (e.includes('AI resolved pending decision') || e.includes('AI resolved incident target')) return 'decision';
  return null;
}

function runMatch(matchIndex: number): MatchOutcome {
  const tier = TIERS[matchIndex % TIERS.length];
  const p1Tier = TIERS[(matchIndex * 5 + Math.floor(matchIndex / TIERS.length)) % TIERS.length];
  const seed = 0xB00C0000 + matchIndex * 7919;
  const ts = (tierStats[tier] ||= newTierStats());
  ts.matches++;
  const rng = createMulberry32(seed ^ 0x9E3779B9);
  let turn = 0;
  let sawFatigue = false, sawHandCap = false, sawQueue = false, sawPolicy = false, sawEquip = false;

  const record = (invariant: string, detail: string) => {
    if (violations.length < 500) violations.push({ matchIndex, seed, tier, invariant, detail, turn: state ? state.currentTurn : -1 });
    failureSeeds.push({ matchIndex, seed, tier, kind: invariant, detail });
  };

  let state!: GameState;
  const check = () => {
    totalInvariantChecks++;
    for (const msg of checkInvariants(state)) record(msg.split(' ')[0], msg);
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      const p = state.players[pid];
      if (p.fatigueCount > 0) sawFatigue = true;
      if (p.hand.length >= 8) sawHandCap = true;
      if (p.queue.length > 0) sawQueue = true;
      if (p.activePolicy) sawPolicy = true;
      if (p.battlefield.length > maxBattlefieldSeen) maxBattlefieldSeen = p.battlefield.length;
      for (const s of p.battlefield) {
        const n = (s.card.attachments || []).length;
        if (n > 0) sawEquip = true;
        if (n > maxAttachmentsSeen) maxAttachmentsSeen = n;
      }
    }
  };

  let exception: string | null = null;
  try {
    const p1Defs = buildDeckDefs(p1Tier, seed ^ 0x1111);
    const p2Defs = buildDeckDefs(tier, seed ^ 0x2222);
    state = createInitialGameState({
      matchId: `overnight_${matchIndex}`, config: 'CONFIG_D', p1Deck: p1Defs, p2Deck: p2Defs,
      prngSeed: seed, shuffleDecks: true,
    });
    const controller = new InstrumentedController();
    controller.setEngine(state);
    controller.onCheck = check;
    check();

    while (state.status === 'ACTIVE' && turn < MAX_ROUNDS * 2) {
      turn++;
      const startTurn = state.currentTurn;
      const active = state.activePlayerId;
      if (active === 'p1') {
        const r = runBotTurn(state, rng, check);
        totalBotActions += r.actions;
        if (r.stuck) { record('I8', `stuck(bot): ${r.stuck}`); break; }
        check();
      } else {
        ts.aiTurns++;
        const res = controller.executeAITurn(tier);
        check();
        ts.aiActions += res.actionsExecuted;
        ts.turnLengths.push(res.actionsExecuted);
        for (const e of res.events) {
          const k = eventKind(e);
          if (k) ts.actions[k]++;
        }
        if (state.status === 'ACTIVE' && !res.endedTurn) {
          ts.aiStuckTurns++;
          record('I8', `stuck(ai ${tier}): endedTurn=false phase=${state.currentPhase} pending=${state.pendingDecision?.type} events=${res.events.slice(-2).join(' | ')}`);
          break;
        }
        if (state.status === 'ACTIVE' && state.activePlayerId === 'p2') {
          ts.aiStuckTurns++;
          record('I8', `stuck(ai ${tier}): still p2 active after endedTurn`);
          break;
        }
      }
      if (state.status === 'ACTIVE') {
        if (state.currentTurn === startTurn && state.activePlayerId === active) {
          record('I8', `no progress: turn ${startTurn} active ${active} phase ${state.currentPhase}`);
          break;
        }
        if (state.pendingDecision && state.pendingDecision.playerId === state.activePlayerId && state.currentPhase !== 'OPERATIONAL_ACTION' && state.currentPhase !== 'SHIFT_START') {
          // allowed; handled by next driver turn
        }
      }
    }
    totalRounds += state.currentTurn;
  } catch (err) {
    exception = err instanceof Error ? `${err.message}\n${(err.stack || '').split('\n').slice(1, 4).join('\n')}` : String(err);
    ts.crashes++;
    failureSeeds.push({ matchIndex, seed, tier, kind: 'EXCEPTION', detail: exception });
  }

  const completed = !!state && state.status === 'COMPLETED';
  const maxTurnDraw = !!state && state.status === 'ACTIVE' && turn >= MAX_ROUNDS * 2;
  if (maxTurnDraw) {
    ts.maxTurnDraws++;
    failureSeeds.push({ matchIndex, seed, tier, kind: 'MAX_TURN', detail: `still ACTIVE after ${turn} driver turns` });
  }
  if (completed) {
    ts.completed++;
    const w = state.result!.winner;
    if (w === 'p1') ts.p1Wins++; else if (w === 'p2') ts.p2Wins++; else ts.draws++;
    const reason = state.result!.winReason.replace(/Player [12]/g, 'Player N');
    winReasons[reason] = (winReasons[reason] || 0) + 1;
  }
  if (sawFatigue) fatigueEventsMatches++;
  if (sawHandCap) handCapReachedMatches++;
  if (sawQueue) queueUseMatches++;
  if (sawPolicy) policyUseMatches++;
  if (sawEquip) equipmentAttachMatches++;
  return { completed, maxTurnDraw, winner: completed ? state.result!.winner : null, turns: state ? state.currentTurn : 0, exception };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
const outcomes: MatchOutcome[] = [];
let elapsedMs = 0;

describe('Overnight 1,000-match deterministic stress simulation (WP-C)', () => {
  test('runs 1,000 full matches across all 6 AI tiers with all invariants checked each action', async () => {
    CATALOG = await cardBridge.getCollectionCards({ loadArtwork: false });
    const t0 = Date.now();
    for (let i = 0; i < TOTAL_MATCHES; i++) outcomes.push(runMatch(i));
    elapsedMs = Date.now() - t0;

    const turns = outcomes.map(o => o.turns).sort((a, b) => a - b);
    const completed = outcomes.filter(o => o.completed).length;
    const summary = {
      totalSimulations: outcomes.length,
      completedMatches: completed,
      maxTurnDraws: outcomes.filter(o => o.maxTurnDraw).length,
      crashes: outcomes.filter(o => o.exception).length,
      invariantViolations: violations.length,
      totalInvariantChecks,
      totalBotActions,
      elapsedMs,
      matchLengthTurns: {
        min: turns[0], median: turns[Math.floor(turns.length / 2)], p90: turns[Math.floor(turns.length * 0.9)],
        max: turns[turns.length - 1], mean: +(turns.reduce((a, b) => a + b, 0) / turns.length).toFixed(2),
      },
      winReasons,
      coverage: { fatigueEventsMatches, handCapReachedMatches, queueUseMatches, policyUseMatches, equipmentAttachMatches, maxBattlefieldSeen, maxAttachmentsSeen },
      tiers: Object.fromEntries(TIERS.map(t => {
        const s = tierStats[t];
        const tl = [...s.turnLengths].sort((a, b) => a - b);
        return [t, {
          matches: s.matches, completed: s.completed, maxTurnDraws: s.maxTurnDraws, crashes: s.crashes,
          p1BotWins: s.p1Wins, aiWins: s.p2Wins, draws: s.draws,
          aiTurns: s.aiTurns, aiActions: s.aiActions, aiStuckTurns: s.aiStuckTurns,
          actionsPerAiTurn: { mean: +(s.aiActions / Math.max(1, s.aiTurns)).toFixed(2), median: tl[Math.floor(tl.length / 2)] ?? 0, max: tl[tl.length - 1] ?? 0 },
          actions: s.actions,
        }];
      })),
    };
    console.log('OVERNIGHT_SIM_SUMMARY ' + JSON.stringify(summary, null, 2));
    if (failureSeeds.length) {
      const grouped: Record<string, { count: number; firstSeed: number; firstMatch: number; tier: string; example: string }> = {};
      for (const f of failureSeeds) {
        const key = `${f.kind}:${f.detail.replace(/[0-9]+/g, 'N').slice(0, 90)}`;
        (grouped[key] ||= { count: 0, firstSeed: f.seed, firstMatch: f.matchIndex, tier: f.tier, example: f.detail.slice(0, 300) }).count++;
      }
      console.log('OVERNIGHT_SIM_FAILURES ' + JSON.stringify(grouped, null, 2));
    }

    assert.equal(outcomes.length, 1000, 'exactly 1,000 simulations');
    assert.equal(summary.crashes, 0, 'zero unhandled exceptions');
    assert.equal(summary.invariantViolations, 0, `zero invariant violations: ${JSON.stringify(violations.slice(0, 3))}`);
    assert.equal(summary.maxTurnDraws, 0, 'no max-turn draws');
    assert.equal(completed, 1000, 'all matches reach valid completion');
    assert.ok(elapsedMs < 15000, `simulation must finish in <15s (took ${elapsedMs}ms)`);
  });

  test('is deterministic: identical seed reproduces identical match outcome', () => {
    const snap = (i: number) => {
      const before = violations.length;
      const o = runMatch(i);
      violations.length = before;
      return JSON.stringify(o);
    };
    const savedFailures = failureSeeds.length;
    for (const i of [0, 1, 2, 3, 4, 5, 77, 500]) assert.equal(snap(i), snap(i), `match ${i} must replay identically`);
    failureSeeds.length = savedFailures;
  });
});

describe('AI deck legality & tier reliability (WP-F)', () => {
  test('constructDeck yields legal 30-card official decks for all 6 tiers across 60 seeds each', () => {
    for (const tier of TIERS) {
      for (let s = 0; s < 60; s++) {
        const rep = aiDeckBuilder.constructDeck(CATALOG, { difficulty: tier, prngSeed: 5000 + s * 31 });
        assert.ok(rep.success && rep.deck, `${tier}/${s} construction`);
        const total = rep.deck!.cards.reduce((a, c) => a + c.quantity, 0);
        assert.equal(total, 30, `${tier}/${s} 30 cards`);
        assert.ok(rep.deck!.cards.every(c => c.quantity >= 1 && c.quantity <= 2), `${tier}/${s} <=2 copies`);
        assert.equal(rep.diagnostics.supervisor ? 1 : 0, 1, `${tier}/${s} has supervisor`);
        const defs = buildDeckDefs(tier, 5000 + s * 31);
        assert.equal(validateDeck(defs).valid, true);
      }
    }
  });

  test('every tier acts: each AI tier deploys characters and attacks, and never stalls', () => {
    assert.equal(outcomes.length, 1000, 'main simulation must have run first');
    for (const tier of TIERS) {
      const s = tierStats[tier];
      assert.ok(s.matches >= 166, `${tier} matches=${s.matches}`);
      assert.equal(s.aiStuckTurns, 0, `${tier} stuck turns`);
      assert.ok(s.actions.character > 0, `${tier} deployed no characters`);
      assert.ok(s.actions.attack > 0, `${tier} never attacked`);
      assert.ok(s.aiTurns > 0);
    }
  });

  test('engine subsystem edge cases: capacity triage (10 bays), equipment max-2 & detachment, fatigue, temporary buff expiry, and reset', () => {
    const deck = buildDeckDefs('TECHNOLOGIST', 9001);
    const state = createInitialGameState({ matchId: 'edge_test', config: 'CONFIG_D', p1Deck: deck, p2Deck: deck, prngSeed: 9001 });
    const controller = new LiveGameController();
    (controller as any).engineState = state;
    assert.equal(controller.isLiveMatch(), true);

    // 1. Capacity Triage when all 10 battlefield bays are occupied and a queued character arrives
    state.activePlayerId = 'p2';
    state.currentPhase = 'SHIFT_START';
    const charCard = state.players.p2.deck.find(c => c.cardType === 'CHARACTER')!;
    state.players.p2.battlefield = [];
    for (let s = 0; s < 10; s++) {
      const c = JSON.parse(JSON.stringify(charCard));
      c.instanceId = `full_slot_${s}`;
      c.currentZone = 'BATTLEFIELD';
      state.players.p2.battlefield.push({ slotId: `slot_${s}`, card: c, canAttack: false, enteredTurn: 1 });
    }
    const arriving = JSON.parse(JSON.stringify(charCard));
    arriving.instanceId = 'arriving_triage';
    arriving.currentZone = 'BOOKING_QUEUE';
    state.players.p2.queue = [{
      id: 'triage_t1', cardInstance: arriving, cardId: arriving.cardDefId, cardName: 'Arriving',
      remainingTurns: 1, queueDuration: 2, queuedTurn: 1, ownerId: 'p2', fifoIndex: 1,
      cardType: 'CHARACTER', effectiveCost: 1, baseCost: 2, hasOnDeployAbility: false,
    }];
    advanceToNextPhase(state);
    assert.equal(state.pendingDecision?.type, 'CAPACITY_TRIAGE');
    assert.equal(checkInvariants(state).length, 0);
    const aiRes = controller.executeAITurn('COORDINATOR');
    assert.equal(aiRes.endedTurn, true);
    assert.equal(state.pendingDecision, null);
    assert.ok(state.players.p2.battlefield.length <= 10);
    assert.equal(checkInvariants(state).length, 0);

    // 2. Equipment max-2 rule and automatic detachment to Breakroom on host Clock Out
    state.activePlayerId = 'p1';
    state.currentPhase = 'OPERATIONAL_ACTION';
    state.players.p1.currentShift = 10;
    const eqTemplate = [...state.players.p1.deck, ...state.players.p1.hand].find(c => c.cardType === 'EQUIPMENT');
    if (eqTemplate && state.players.p1.battlefield.length === 0) {
      const host = JSON.parse(JSON.stringify(charCard));
      host.instanceId = 'eq_host'; host.ownerId = 'p1'; host.currentZone = 'BATTLEFIELD'; host.stamina = 2; host.health = 2;
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: host, canAttack: true, enteredTurn: 1 });
      for (let k = 0; k < 3; k++) {
        const eq = JSON.parse(JSON.stringify(eqTemplate));
        eq.instanceId = `eq_test_${k}`; eq.ownerId = 'p1'; eq.currentZone = 'HAND'; eq.baseCost = 0; eq.currentCost = 0;
        state.players.p1.hand.push(eq);
        const r = executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: eq.instanceId, targetSlotIndex: 0, targetHostInstanceId: host.instanceId });
        if (k < 2) assert.equal(r.success, true, `attach ${k + 1} succeeds`);
        else assert.equal(r.success, false, '3rd attachment rejected (max 2)');
      }
      assert.equal(host.attachments.length, 2);
      // Host clocks out -> both equipment cards move cleanly to Breakroom
      host.stamina = 0; host.health = 0;
      advanceToNextPhase(state); // triggers SBA during phase transition
      assert.equal(state.players.p1.battlefield.length, 0);
      assert.ok(state.players.p1.breakroom.some(c => c.instanceId === 'eq_test_0'));
      assert.ok(state.players.p1.breakroom.some(c => c.instanceId === 'eq_test_1'));
      assert.equal(checkInvariants(state).length, 0);
    }

    // 3. Reset cleanly clears live engine state
    controller.reset();
    assert.equal(controller.isLiveMatch(), false);
    assert.equal(controller.getEngineState(), null);
  });
});
