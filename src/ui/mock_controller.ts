/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Visual Development Phase V1 — Mock Game Controller
 * 
 * Standalone mock controller providing realistic CCG demonstration state,
 * tactical board data, queue tickets, interactive triggers, and combat animations.
 * Completely decoupled from real engine mechanics.
 */

import { VisualGameState, GameViewCard, QueueTicketView, CombatEventLog, PendingDecisionView, BattlefieldSlotView } from './types';
import type { AIActionStep } from './archive/aiOpponent';
import { OFFICIAL_SET_1_CARDS } from './officialSet1';

function createDemoCard(officialSet1Id: string, overrides?: Partial<GameViewCard>): GameViewCard {
  const def = OFFICIAL_SET_1_CARDS.find((c) => c.playableCardId === officialSet1Id) || OFFICIAL_SET_1_CARDS[0];
  const keywords = Array.isArray(def.keywords) ? [...def.keywords] : [];
  return {
    id: def.playableCardId,
    templateId: def.playableCardId,
    name: def.displayName,
    cardType: def.cardType,
    rarity: def.rarity,
    department: def.department,
    shiftCost: def.shiftCost,
    attack: def.attack ?? def.efficiency,
    health: def.health ?? def.stamina,
    maxHealth: def.maxHealth ?? def.maxStamina,
    efficiency: def.efficiency,
    stamina: def.stamina,
    maxStamina: def.maxStamina,
    influence: 1,
    keywords,
    isGuard: def.cardType === 'CHARACTER' && keywords.some((k) => k.toLowerCase().includes('guard')),
    abilityName: def.abilityName || undefined,
    abilityDesc: def.abilityDesc || undefined,
    flavor: def.flavor,
    avatarGradient: 'from-amber-600 to-amber-900',
    iconName: 'Wrench',
    ...overrides,
  };
}

export function createInitialDemoState(): VisualGameState {
  return {
    matchId: 'bw-match-772',
    turnNumber: 4,
    activePhase: 'OPERATIONAL_ACTION',
    activePlayerSide: 'PLAYER',
    player: {
      id: 'p1-avery',
      name: 'Avery Chen (Floor Coordinator)',
      title: 'Floor Coordinator',
      department: 'TECH',
      avatarGradient: 'from-amber-600 via-amber-700 to-amber-900',
      playerHealth: 24,
      maxPlayerHealth: 30,
      morale: 24,
      maxMorale: 30,
      shiftAvailable: 6,
      shiftCap: 6,
      hand: [
        createDemoCard('bw-s1-012'),
        createDemoCard('bw-s1-016'),
        createDemoCard('bw-s1-010'),
        createDemoCard('bw-s1-023'),
        createDemoCard('bw-s1-006'),
      ],
      deckCount: 18,
      discardCount: 4,
      battlefield: [
        { slotIndex: 0, character: null },
        {
          slotIndex: 1,
          character: createDemoCard('bw-s1-006', { isExhausted: false }),
        },
        {
          slotIndex: 2,
          character: createDemoCard('bw-s1-001', { isGuard: true }),
        },
        {
          slotIndex: 3,
          character: createDemoCard('bw-s1-008', { isExhausted: true }),
        },
        { slotIndex: 4, character: null },
      ],
      activePolicy: null,
    },
    opponent: {
      id: 'p2-marcus',
      name: 'Marcus Vance (Systems Architect)',
      title: 'Systems Architect',
      department: 'ADMIN',
      avatarGradient: 'from-rose-700 via-rose-800 to-red-950',
      playerHealth: 19,
      maxPlayerHealth: 30,
      morale: 19,
      maxMorale: 30,
      shiftAvailable: 5,
      shiftCap: 6,
      hand: [
        createDemoCard('bw-s1-007'),
        createDemoCard('bw-s1-009'),
        createDemoCard('bw-s1-020'),
        createDemoCard('bw-s1-024'),
      ],
      deckCount: 16,
      discardCount: 7,
      battlefield: [
        {
          slotIndex: 0,
          character: createDemoCard('bw-s1-007', { stamina: 2 }),
        },
        {
          slotIndex: 1,
          character: createDemoCard('bw-s1-009', { isExhausted: true }),
        },
        {
          slotIndex: 2,
          character: createDemoCard('bw-s1-002', { isGuard: true }),
        },
        { slotIndex: 3, character: null },
        {
          slotIndex: 4,
          character: createDemoCard('bw-s1-006', { isExhausted: false }),
        },
      ],
      activePolicy: null,
    },
    queue: [
      {
        id: 'q-4091',
        ticketNumber: '#BK-4091',
        card: createDemoCard('bw-s1-008'),
        turnsRemaining: 1,
        owner: 'PLAYER',
        priorityLevel: 'EXPEDITED'
      },
      {
        id: 'q-4092',
        ticketNumber: '#BK-4092',
        card: createDemoCard('bw-s1-011'),
        turnsRemaining: 2,
        owner: 'OPPONENT',
        priorityLevel: 'STANDARD'
      },
      {
        id: 'q-4093',
        ticketNumber: '#BK-4093',
        card: createDemoCard('bw-s1-015'),
        turnsRemaining: 3,
        owner: 'PLAYER',
        priorityLevel: 'STANDARD'
      }
    ],
    pendingDecision: null,
    recentCombatLog: [
      {
        id: 'log-1',
        turn: 3,
        timestamp: '14:22:05',
        attackerName: 'Avery Chen, Floor Coordinator',
        attackerPlayer: 'PLAYER',
        targetName: 'Waitlist Courier',
        damage: 3,
        counterDamage: 2,
        isDirectAttack: false
      },
      {
        id: 'log-2',
        turn: 3,
        timestamp: '14:22:18',
        attackerName: 'Prof Helena Thorne',
        attackerPlayer: 'OPPONENT',
        targetName: 'Avery Chen, Floor Coordinator',
        damage: 5,
        isDirectAttack: true
      }
    ],
    isMatchFinished: false,
    winner: null
  };
}

export class MockGameController {
  private state: VisualGameState;
  private listeners: ((state: VisualGameState) => void)[] = [];

  constructor(initialState?: VisualGameState) {
    this.state = initialState || createInitialDemoState();
  }

  public getState(): VisualGameState {
    return this.state;
  }

  public subscribe(listener: (state: VisualGameState) => void): () => void {
    this.listeners.push(listener);
    listener(this.state);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach(l => l(this.state));
  }

  public reset() {
    this.state = createInitialDemoState();
    this.notify();
  }

  public loadCustomState(state: VisualGameState) {
    this.state = state;
    this.notify();
  }

  public advancePhase() {
    const phases: VisualGameState['activePhase'][] = [
      'SHIFT_START',
      'SHIFT_BUDGETING',
      'ADMINISTRATIVE_DRAW',
      'OPERATIONAL_ACTION',
      'CLOCK_OUT'
    ];
    const currentIndex = phases.indexOf(this.state.activePhase);
    const nextIndex = (currentIndex + 1) % phases.length;
    const nextPhase = phases[nextIndex];

    let newTurnNumber = this.state.turnNumber;
    let nextPlayer = this.state.activePlayerSide;

    let player = { ...this.state.player };
    let opponent = { ...this.state.opponent };
    let queue = [...this.state.queue];

    if (nextPhase === 'SHIFT_START') {
      // Phase 1: Shift Start — Ready all battlefield characters, advance queue countdowns
      const activeSide = this.state.activePlayerSide === 'PLAYER' ? player : opponent;
      activeSide.battlefield = activeSide.battlefield.map(slot => ({
        ...slot,
        character: slot.character ? { ...slot.character, isExhausted: false } : null
      }));

      // Phase 2 (WS-C2): Decrement queue countdown and remove expired (0-turn) tickets exactly once
      const remainingQueue: typeof queue = [];
      for (const ticket of queue) {
        const remaining = ticket.turnsRemaining - 1;
        if (remaining <= 0) {
          // Ticket expired: remove from queue; if POLICY, enact into owner's activePolicy slot
          if (ticket.card.cardType === 'POLICY') {
            if (ticket.owner === 'PLAYER') {
              player = { ...player, activePolicy: ticket.card };
            } else {
              opponent = { ...opponent, activePolicy: ticket.card };
            }
          }
        } else {
          remainingQueue.push({
            ...ticket,
            turnsRemaining: remaining,
            priorityLevel: remaining === 1 ? 'EXPEDITED' : ticket.priorityLevel
          });
        }
      }
      queue = remainingQueue;
    } else if (nextPhase === 'SHIFT_BUDGETING') {
      // Phase 2: Shift Budgeting — Refill Shift capacity up to cap (max 10)
      const activeSide = this.state.activePlayerSide === 'PLAYER' ? player : opponent;
      activeSide.shiftCap = Math.min(10, activeSide.shiftCap);
      activeSide.shiftAvailable = activeSide.shiftCap;
    } else if (nextPhase === 'ADMINISTRATIVE_DRAW') {
      // Phase 3: Administrative Draw — Draw 1 card if hand cap < 8
      const activeSide = this.state.activePlayerSide === 'PLAYER' ? player : opponent;
      if (activeSide.hand.length < 8 && activeSide.deckCount > 0) {
        activeSide.deckCount = Math.max(0, activeSide.deckCount - 1);
      }
    } else if (nextPhase === 'CLOCK_OUT') {
      // Phase 5: Clock Out — Expire temporary buffs and hand off turn to other player
      // Telephoto Zoom check: Broadcast 4K Camera Rig occupying centre slot (slotIndex 2) generates +1 Efficiency
      const currentActiveSide = this.state.activePlayerSide === 'PLAYER' ? player : opponent;
      const centreSlot = currentActiveSide.battlefield.find(s => s.slotIndex === 2);
      if (centreSlot && centreSlot.character && !centreSlot.character.isSilenced) {
        if (centreSlot.character.abilityName === 'Telephoto Zoom') {
          const nextEff = (centreSlot.character.efficiency || 0) + 1;
          centreSlot.character = {
            ...centreSlot.character,
            efficiency: nextEff,
            attack: nextEff
          };
        }
      }

      player.battlefield = player.battlefield.map(slot => ({
        ...slot,
        character: slot.character ? { ...slot.character, staminaBuffer: 0 } : null
      }));
      opponent.battlefield = opponent.battlefield.map(slot => ({
        ...slot,
        character: slot.character ? { ...slot.character, staminaBuffer: 0 } : null
      }));

      // Handoff to opponent
      nextPlayer = this.state.activePlayerSide === 'PLAYER' ? 'OPPONENT' : 'PLAYER';
      if (nextPlayer === 'PLAYER') {
        newTurnNumber += 1;
        player.shiftCap = Math.min(10, player.shiftCap + 1);
        opponent.shiftCap = Math.min(10, opponent.shiftCap + 1);
      }
    }

    this.state = {
      ...this.state,
      turnNumber: newTurnNumber,
      activePhase: nextPhase,
      activePlayerSide: nextPlayer,
      player,
      opponent,
      queue
    };

    this.notify();
  }

  private recalculateBattlefieldSlots(existingSlots: BattlefieldSlotView[]): BattlefieldSlotView[] {
    const occupiedCount = existingSlots.filter(s => s.character !== null).length;
    let maxSlotIdx = -1;
    existingSlots.forEach(s => {
      if (s.character !== null && s.slotIndex > maxSlotIdx) {
        maxSlotIdx = s.slotIndex;
      }
    });
    const visibleCount = Math.min(10, Math.max(5, occupiedCount + 1, maxSlotIdx + 1));
    const newSlots: BattlefieldSlotView[] = [];
    for (let i = 0; i < visibleCount; i++) {
      const existing = existingSlots.find(s => s.slotIndex === i);
      newSlots.push(existing ? { ...existing } : { slotIndex: i, character: null });
    }
    return newSlots;
  }

  public playCard(cardId: string, targetSlotIndex: number, targetHostInstanceId?: string): boolean {
    const cardIndex = this.state.player.hand.findIndex(c => c.id === cardId);
    if (cardIndex === -1) return false;

    const card = this.state.player.hand[cardIndex];

    // Deployment tax from opposing Asset Tag Interrogation or Strict Audit Policy
    let deployTax = 0;
    if (card.cardType === 'CHARACTER') {
      const hasAssetTaxUnit = this.state.opponent.battlefield.some(
        s => s.character && s.character.stamina > 0 && !s.character.isSilenced &&
             s.character.abilityName === 'Asset Tag Interrogation'
      );
      if (hasAssetTaxUnit) deployTax += 1;

      const oppPolicy = this.state.opponent.activePolicy;
      if (oppPolicy && (oppPolicy.abilityName === 'Strict Audit Checklist' || oppPolicy.name.includes('Strict Audit'))) {
        deployTax += 1;
      }
    }

    const totalCost = card.shiftCost + deployTax;
    if (this.state.player.shiftAvailable < totalCost) return false;

    if (card.cardType === 'CHARACTER') {
      // Validate slot availability
      const slot = this.state.player.battlefield.find(s => s.slotIndex === targetSlotIndex);
      if (!slot || slot.character !== null) return false;

      // Continuous Trip Hazard Zone policy check
      const oppPolicy = this.state.opponent.activePolicy;
      const hasTripHazard = oppPolicy && oppPolicy.abilityName === 'Trip Hazard Zone';
      const isRush = card.keywords?.some(k => k.toLowerCase().includes('rush'));
      const isExhausted = hasTripHazard ? true : !isRush;

      const newHand = [...this.state.player.hand];
      newHand.splice(cardIndex, 1);

      const updatedBattlefield = this.state.player.battlefield.map(s => {
        if (s.slotIndex === targetSlotIndex) {
          return {
            ...s,
            character: { ...card, isExhausted }
          };
        }
        return s;
      });
      const newBattlefield = this.recalculateBattlefieldSlots(updatedBattlefield);

      this.state = {
        ...this.state,
        player: {
          ...this.state.player,
          shiftAvailable: this.state.player.shiftAvailable - totalCost,
          hand: newHand,
          battlefield: newBattlefield
        }
      };

      this.notify();
      return true;
    } else if (card.cardType === 'EQUIPMENT') {
      // Find target friendly host minion
      const hostSlot = this.state.player.battlefield.find(
        s => s.character && (
          (targetHostInstanceId && (s.character.id === targetHostInstanceId || s.character.templateId === targetHostInstanceId)) ||
          (targetSlotIndex !== undefined && targetSlotIndex >= 0 && s.slotIndex === targetSlotIndex)
        )
      );

      if (!hostSlot || !hostSlot.character || hostSlot.character.stamina <= 0) {
        return false;
      }

      // Max 2 attachments per character
      const currentAttachments = hostSlot.character.attachments || [];
      if (currentAttachments.length >= 2) {
        return false;
      }

      const newHand = [...this.state.player.hand];
      newHand.splice(cardIndex, 1);

      const grantedKeywords = Array.isArray(card.keywords) ? [...card.keywords] : [];
      const isGuard = hostSlot.character.isGuard || card.isGuard || grantedKeywords.some(k => k.toLowerCase().includes('guard'));

      const newAttachments = [...currentAttachments, card.name];
      const newBattlefield = this.state.player.battlefield.map(s => {
        if (s.slotIndex === hostSlot.slotIndex) {
          return {
            ...s,
            character: {
              ...s.character!,
              attack: (s.character!.attack ?? s.character!.efficiency) + (card.attack ?? (card.efficiency || 0)),
              health: (s.character!.health ?? s.character!.stamina) + (card.health ?? (card.stamina || 0)),
              maxHealth: (s.character!.maxHealth ?? s.character!.maxStamina) + (card.maxHealth ?? (card.maxStamina ?? (card.health ?? (card.stamina || 0)))),
              efficiency: s.character!.efficiency + (card.efficiency || 0),
              stamina: s.character!.stamina + (card.stamina || 0),
              maxStamina: s.character!.maxStamina + (card.maxStamina || card.stamina || 0),
              isGuard,
              keywords: Array.from(new Set([...(s.character!.keywords || []), ...grantedKeywords])),
              attachments: newAttachments
            }
          };
        }
        return s;
      });

      this.state = {
        ...this.state,
        player: {
          ...this.state.player,
          shiftAvailable: this.state.player.shiftAvailable - card.shiftCost,
          hand: newHand,
          battlefield: newBattlefield
        },
        recentCombatLog: [
          {
            id: `log-${Date.now()}`,
            turn: this.state.turnNumber,
            timestamp: new Date().toLocaleTimeString(),
            attackerName: card.name,
            attackerPlayer: 'PLAYER',
            targetName: hostSlot.character.name,
            damage: 0,
            isDirectAttack: false
          },
          ...this.state.recentCombatLog
        ]
      };

      this.notify();
      return true;
    } else if (card.cardType === 'POLICY') {
      const newHand = [...this.state.player.hand];
      newHand.splice(cardIndex, 1);

      const newQueue = [...this.state.queue];
      let newBattlefield = [...this.state.player.battlefield];

      // If Executive Exemption, resolve the front queue ticket immediately
      if (card.abilityName === 'Executive Exemption') {
        if (newQueue.length > 0) {
          const frontTicket = newQueue.shift()!;
          const emptySlot = newBattlefield.find(s => s.character === null);
          if (emptySlot && frontTicket.card) {
            newBattlefield = newBattlefield.map(s => {
              if (s.slotIndex === emptySlot.slotIndex) {
                return {
                  ...s,
                  character: { ...frontTicket.card!, isExhausted: false }
                };
              }
              return s;
            });
          } else if (frontTicket.card) {
            newHand.push(frontTicket.card);
          }
        }
      }

      this.state = {
        ...this.state,
        queue: newQueue,
        player: {
          ...this.state.player,
          shiftAvailable: this.state.player.shiftAvailable - card.shiftCost,
          hand: newHand,
          battlefield: newBattlefield,
          activePolicy: card
        },
        recentCombatLog: [
          {
            id: `log-${Date.now()}`,
            turn: this.state.turnNumber,
            timestamp: new Date().toLocaleTimeString(),
            attackerName: card.name,
            attackerPlayer: 'PLAYER',
            targetName: 'Booking Office Policy Alcove',
            damage: 0,
            isDirectAttack: false
          },
          ...this.state.recentCombatLog
        ]
      };

      this.notify();
      return true;
    } else if (card.cardType === 'INCIDENT') {
      // Check if targeted incident (Dark Roast on the Soundcraft)
      if (card.name.includes('Dark Roast') || card.abilityName === 'Fader Corroder') {
        const allSlots = [
          ...this.state.opponent.battlefield.map(s => ({ ...s, isOpponent: true })),
          ...this.state.player.battlefield.map(s => ({ ...s, isOpponent: false }))
        ];
        const targetSlot = allSlots.find(
          s => s.character && (
            (targetHostInstanceId && (s.character.id === targetHostInstanceId || s.character.templateId === targetHostInstanceId)) ||
            (targetSlotIndex !== undefined && targetSlotIndex >= 0 && s.slotIndex === targetSlotIndex)
          )
        );

        if (!targetSlot || !targetSlot.character || targetSlot.character.stamina <= 0) {
          return false;
        }

        const newHand = [...this.state.player.hand];
        newHand.splice(cardIndex, 1);

        const updateSlots = (slots: typeof this.state.player.battlefield) =>
          slots.map(s => {
            if (s.slotIndex === targetSlot.slotIndex) {
              return {
                ...s,
                character: {
                  ...s.character!,
                  isSilenced: true,
                  isExhausted: true,
                  keywords: [],
                  staminaBuffer: 0
                }
              };
            }
            return s;
          });

        this.state = {
          ...this.state,
          player: {
            ...this.state.player,
            shiftAvailable: this.state.player.shiftAvailable - card.shiftCost,
            hand: newHand,
            battlefield: targetSlot.isOpponent ? this.state.player.battlefield : updateSlots(this.state.player.battlefield)
          },
          opponent: {
            ...this.state.opponent,
            battlefield: targetSlot.isOpponent ? updateSlots(this.state.opponent.battlefield) : this.state.opponent.battlefield
          },
          recentCombatLog: [
            {
              id: `log-${Date.now()}`,
              turn: this.state.turnNumber,
              timestamp: new Date().toLocaleTimeString(),
              attackerName: card.name,
              attackerPlayer: 'PLAYER',
              targetName: targetSlot.character.name,
              damage: 0,
              isDirectAttack: false
            },
            ...this.state.recentCombatLog
          ]
        };

        this.notify();
        return true;
      } else if (card.name.includes('Projector Bulb') || card.abilityName === 'Cap Stone Order') {
        // AoE Catastrophe (Projector Bulb Catastrophe)
        const newHand = [...this.state.player.hand];
        newHand.splice(cardIndex, 1);

        const updatedOpponentSlots = this.state.opponent.battlefield.map(s => {
          if (!s.character) return s;
          const remainingStamina = (s.character.health ?? s.character.stamina) - 2;
          return {
            ...s,
            character: remainingStamina > 0 ? { ...s.character, stamina: remainingStamina, health: remainingStamina } : null
          };
        });

        const updatedPlayerSlots = this.state.player.battlefield.map(s => {
          if (!s.character) return s;
          const remainingStamina = (s.character.health ?? s.character.stamina) - 2;
          return {
            ...s,
            character: remainingStamina > 0 ? { ...s.character, stamina: remainingStamina, health: remainingStamina } : null
          };
        });

        this.state = {
          ...this.state,
          player: {
            ...this.state.player,
            shiftAvailable: this.state.player.shiftAvailable - card.shiftCost,
            hand: newHand,
            battlefield: updatedPlayerSlots
          },
          opponent: {
            ...this.state.opponent,
            battlefield: updatedOpponentSlots
          },
          recentCombatLog: [
            {
              id: `log-${Date.now()}`,
              turn: this.state.turnNumber,
              timestamp: new Date().toLocaleTimeString(),
              attackerName: card.name,
              attackerPlayer: 'PLAYER',
              targetName: 'All Battlefield Characters (AOE)',
              damage: 2,
              isDirectAttack: false
            },
            ...this.state.recentCombatLog
          ]
        };

        this.notify();
        return true;
      } else if (card.abilityName === 'Gaffer Tape Patch') {
        // E-12: Friendly heal incident (Emergency Coffee Stash)
        const targetSlot = this.state.player.battlefield.find(
          s => s.character && (
            (targetHostInstanceId && (s.character.id === targetHostInstanceId || s.character.templateId === targetHostInstanceId)) ||
            (targetSlotIndex !== undefined && targetSlotIndex >= 0 && s.slotIndex === targetSlotIndex)
          )
        ) || this.state.player.battlefield.find(s => s.character !== null);

        if (!targetSlot || !targetSlot.character) return false;

        const newHand = [...this.state.player.hand];
        newHand.splice(cardIndex, 1);

        const healedSlots = this.state.player.battlefield.map(s => {
          if (s.slotIndex === targetSlot.slotIndex && s.character) {
            const maxHp = s.character.maxHealth ?? s.character.maxStamina;
            const curHp = s.character.health ?? s.character.stamina;
            const nextHp = Math.min(maxHp, curHp + 3);
            return { ...s, character: { ...s.character, health: nextHp, stamina: nextHp } };
          }
          return s;
        });

        this.state = {
          ...this.state,
          player: {
            ...this.state.player,
            shiftAvailable: this.state.player.shiftAvailable - card.shiftCost,
            hand: newHand,
            battlefield: healedSlots
          },
          recentCombatLog: [
            {
              id: `log-${Date.now()}`,
              turn: this.state.turnNumber,
              timestamp: new Date().toLocaleTimeString(),
              attackerName: card.name,
              attackerPlayer: 'PLAYER',
              targetName: `${targetSlot.character.name} (+3 Health)`,
              damage: 0,
              isDirectAttack: false
            },
            ...this.state.recentCombatLog
          ]
        };
        this.notify();
        return true;
      } else if (card.abilityName === 'Snow Day') {
        // E-12: Return opposing character to hand (Double-Booked Studio 4B)
        const targetSlot = this.state.opponent.battlefield.find(
          s => s.character && (
            (targetHostInstanceId && (s.character.id === targetHostInstanceId || s.character.templateId === targetHostInstanceId)) ||
            (targetSlotIndex !== undefined && targetSlotIndex >= 0 && s.slotIndex === targetSlotIndex)
          )
        ) || this.state.opponent.battlefield.find(s => s.character !== null);

        if (!targetSlot || !targetSlot.character) return false;

        const newHand = [...this.state.player.hand];
        newHand.splice(cardIndex, 1);

        const bouncedChar = targetSlot.character;
        const updatedOppSlots = this.state.opponent.battlefield.map(s =>
          s.slotIndex === targetSlot.slotIndex ? { ...s, character: null } : s
        );

        this.state = {
          ...this.state,
          player: {
            ...this.state.player,
            shiftAvailable: this.state.player.shiftAvailable - card.shiftCost,
            hand: newHand
          },
          opponent: {
            ...this.state.opponent,
            battlefield: updatedOppSlots,
            hand: [...this.state.opponent.hand, bouncedChar]
          },
          recentCombatLog: [
            {
              id: `log-${Date.now()}`,
              turn: this.state.turnNumber,
              timestamp: new Date().toLocaleTimeString(),
              attackerName: card.name,
              attackerPlayer: 'PLAYER',
              targetName: `${bouncedChar.name} (Returned to Hand)`,
              damage: 0,
              isDirectAttack: false
            },
            ...this.state.recentCombatLog
          ]
        };
        this.notify();
        return true;
      } else if (card.abilityName === 'Pending Approval') {
        // E-12: Delay opposing queue ticket by +1 turn
        const oppTicketIdx = this.state.queue.findIndex(t => t.owner === 'OPPONENT');
        if (oppTicketIdx < 0) return false;

        const newHand = [...this.state.player.hand];
        newHand.splice(cardIndex, 1);
        const updatedQueue = this.state.queue.map((t, idx) =>
          idx === oppTicketIdx ? { ...t, turnsRemaining: t.turnsRemaining + 1 } : t
        );

        this.state = {
          ...this.state,
          player: {
            ...this.state.player,
            shiftAvailable: this.state.player.shiftAvailable - card.shiftCost,
            hand: newHand
          },
          queue: updatedQueue,
          recentCombatLog: [
            {
              id: `log-${Date.now()}`,
              turn: this.state.turnNumber,
              timestamp: new Date().toLocaleTimeString(),
              attackerName: card.name,
              attackerPlayer: 'PLAYER',
              targetName: `${updatedQueue[oppTicketIdx].card.name} (+1 Turn Delay)`,
              damage: 0,
              isDirectAttack: false
            },
            ...this.state.recentCombatLog
          ]
        };
        this.notify();
        return true;
      } else {
        // E-12: Generic non-AoE Incident resolution (never falsely deals 2 AoE damage)
        const newHand = [...this.state.player.hand];
        newHand.splice(cardIndex, 1);
        this.state = {
          ...this.state,
          player: {
            ...this.state.player,
            shiftAvailable: this.state.player.shiftAvailable - card.shiftCost,
            hand: newHand
          },
          recentCombatLog: [
            {
              id: `log-${Date.now()}`,
              turn: this.state.turnNumber,
              timestamp: new Date().toLocaleTimeString(),
              attackerName: card.name,
              attackerPlayer: 'PLAYER',
              targetName: 'Incident Resolved',
              damage: 0,
              isDirectAttack: false
            },
            ...this.state.recentCombatLog
          ]
        };
        this.notify();
        return true;
      }
    }

    return false;
  }

  public executeAttack(
    attackerSlotIndex: number, 
    targetSlotIndex: number | 'SUPERVISOR'
  ) {
    if (this.state.activePhase !== 'OPERATIONAL_ACTION') {
      return false;
    }
    const isPlayerAttacker = this.state.activePlayerSide === 'PLAYER';
    const attackerSide = isPlayerAttacker ? this.state.player : this.state.opponent;
    const defenderSide = isPlayerAttacker ? this.state.opponent : this.state.player;

    const attackerSlot = attackerSide.battlefield.find(s => s.slotIndex === attackerSlotIndex);
    if (!attackerSlot || !attackerSlot.character || attackerSlot.character.isExhausted) {
      return false;
    }

    const attacker = attackerSlot.character;

    if (targetSlotIndex === 'SUPERVISOR') {
      // Direct attack to defender Morale
      const newMorale = Math.max(0, defenderSide.morale - attacker.efficiency);
      
      const newAttackerSlots = attackerSide.battlefield.map(s => 
        s.slotIndex === attackerSlotIndex 
          ? { ...s, character: { ...s.character!, isExhausted: true } }
          : s
      );

      const updatedPlayer = isPlayerAttacker
        ? { ...this.state.player, battlefield: newAttackerSlots }
        : { ...this.state.player, morale: newMorale };
      const updatedOpponent = isPlayerAttacker
        ? { ...this.state.opponent, morale: newMorale }
        : { ...this.state.opponent, battlefield: newAttackerSlots };

      const winner = newMorale <= 0 ? (isPlayerAttacker ? 'PLAYER' : 'OPPONENT') : null;

      this.state = {
        ...this.state,
        player: updatedPlayer,
        opponent: updatedOpponent,
        recentCombatLog: [
          {
            id: `log-${Date.now()}`,
            turn: this.state.turnNumber,
            timestamp: new Date().toLocaleTimeString(),
            attackerName: attacker.name,
            attackerPlayer: isPlayerAttacker ? 'PLAYER' : 'OPPONENT',
            targetName: `${defenderSide.name} (Direct)`,
            damage: attacker.efficiency,
            isDirectAttack: true
          },
          ...this.state.recentCombatLog
        ],
        isMatchFinished: newMorale <= 0,
        winner
      };

      this.notify();
      return true;
    } else {
      // Unit combat vs opposing character
      const defenderSlot = defenderSide.battlefield.find(s => s.slotIndex === targetSlotIndex);
      if (!defenderSlot || !defenderSlot.character) return false;

      const defender = defenderSlot.character;

      // Calculate damage exchange with stamina buffer and Heavy Rigging damage reduction
      const defenderReduction = defender.abilityName === 'Heavy Rigging' && !defender.isSilenced ? 1 : 0;
      const attackerReduction = attacker.abilityName === 'Heavy Rigging' && !attacker.isSilenced ? 1 : 0;

      const defenderDamageReceived = Math.max(0, attacker.efficiency - defenderReduction);
      const attackerDamageReceived = Math.max(0, defender.efficiency - attackerReduction);

      let defenderBuffer = defender.staminaBuffer || 0;
      let defenderEffectiveDamage = defenderDamageReceived;
      if (defenderBuffer > 0) {
        const absorbed = Math.min(defenderBuffer, defenderEffectiveDamage);
        defenderBuffer -= absorbed;
        defenderEffectiveDamage -= absorbed;
      }
      const defenderNewStamina = defender.stamina - defenderEffectiveDamage;

      let attackerBuffer = attacker.staminaBuffer || 0;
      let attackerEffectiveDamage = attackerDamageReceived;
      if (attackerBuffer > 0) {
        const absorbed = Math.min(attackerBuffer, attackerEffectiveDamage);
        attackerBuffer -= absorbed;
        attackerEffectiveDamage -= absorbed;
      }
      const attackerNewStamina = attacker.stamina - attackerEffectiveDamage;

      const newAttackerSlots = attackerSide.battlefield.map(s => {
        if (s.slotIndex === attackerSlotIndex) {
          if (attackerNewStamina <= 0) return { ...s, character: null };
          return {
            ...s,
            character: {
              ...s.character!,
              stamina: attackerNewStamina,
              staminaBuffer: attackerBuffer,
              isExhausted: true
            }
          };
        }
        return s;
      });

      const newDefenderSlots = defenderSide.battlefield.map(s => {
        if (s.slotIndex === targetSlotIndex) {
          if (defenderNewStamina <= 0) return { ...s, character: null };
          return {
            ...s,
            character: {
              ...s.character!,
              stamina: defenderNewStamina,
              staminaBuffer: defenderBuffer
            }
          };
        }
        return s;
      });

      const updatedPlayer = isPlayerAttacker
        ? { ...this.state.player, battlefield: this.recalculateBattlefieldSlots(newAttackerSlots) }
        : { ...this.state.player, battlefield: this.recalculateBattlefieldSlots(newDefenderSlots) };
      const updatedOpponent = isPlayerAttacker
        ? { ...this.state.opponent, battlefield: this.recalculateBattlefieldSlots(newDefenderSlots) }
        : { ...this.state.opponent, battlefield: this.recalculateBattlefieldSlots(newAttackerSlots) };

      this.state = {
        ...this.state,
        player: updatedPlayer,
        opponent: updatedOpponent,
        recentCombatLog: [
          {
            id: `log-${Date.now()}`,
            turn: this.state.turnNumber,
            timestamp: new Date().toLocaleTimeString(),
            attackerName: attacker.name,
            attackerPlayer: isPlayerAttacker ? 'PLAYER' : 'OPPONENT',
            targetName: defender.name,
            damage: defenderDamageReceived,
            counterDamage: attackerDamageReceived,
            isDirectAttack: false
          },
          ...this.state.recentCombatLog
        ]
      };

      this.notify();
      return true;
    }
  }

  public getNextAIAction(): AIActionStep {
    if (this.state.activePlayerSide !== 'OPPONENT' || this.state.isMatchFinished) {
      return { type: 'NOOP' };
    }

    if (this.state.activePhase !== 'OPERATIONAL_ACTION') {
      return { type: 'ADVANCE_START' };
    }

    // 1. Ready attackers check
    const readyAttacker = this.state.opponent.battlefield.find(
      s => s.character && !s.character.isExhausted && s.character.stamina > 0
    );

    if (readyAttacker) {
      // Check if Player has Guards
      const playerGuards = this.state.player.battlefield.filter(
        s => s.character && s.character.stamina > 0 && (s.character.isGuard || s.character.keywords?.includes('Front Desk Guard') || s.character.keywords?.includes('GUARD'))
      );

      if (playerGuards.length > 0) {
        const targetGuard = playerGuards.sort((a, b) => a.character!.stamina - b.character!.stamina)[0];
        return {
          type: 'ATTACK',
          attackerSlot: readyAttacker.slotIndex,
          targetSlot: targetGuard.slotIndex,
          isGuardTarget: true,
        };
      } else {
        return {
          type: 'ATTACK',
          attackerSlot: readyAttacker.slotIndex,
          targetSlot: 'SUPERVISOR',
          isGuardTarget: false,
        };
      }
    }

    return { type: 'END_TURN' };
  }

  public executeAITurn(): { actionsExecuted: number; events: string[]; endedTurn: boolean } {
    if (this.state.activePlayerSide !== 'OPPONENT' || this.state.isMatchFinished) {
      return { actionsExecuted: 0, events: ['Cannot run AI: Not opponent turn or match finished.'], endedTurn: false };
    }

    const events: string[] = [];
    let actionsExecuted = 0;

    // Advance to OPERATIONAL_ACTION if in earlier phase
    while (this.state.activePhase !== 'OPERATIONAL_ACTION' && this.state.activePlayerSide === 'OPPONENT' && !this.state.isMatchFinished) {
      this.advancePhase();
      events.push(`Advanced phase to ${this.state.activePhase}`);
    }

    if (this.state.activePhase === 'OPERATIONAL_ACTION' && this.state.activePlayerSide === 'OPPONENT' && !this.state.isMatchFinished) {
      // Find ready attacker
      const readyAttacker = this.state.opponent.battlefield.find(
        s => s.character && !s.character.isExhausted && s.character.stamina > 0
      );

      if (readyAttacker) {
        const playerGuards = this.state.player.battlefield.filter(
          s => s.character && s.character.stamina > 0 && (s.character.isGuard || s.character.keywords?.includes('Front Desk Guard') || s.character.keywords?.includes('GUARD'))
        );

        if (playerGuards.length > 0) {
          const targetGuard = playerGuards.sort((a, b) => a.character!.stamina - b.character!.stamina)[0];
          const ok = this.executeAttack(readyAttacker.slotIndex, targetGuard.slotIndex);
          if (ok) {
            actionsExecuted++;
            events.push(`AI opponent slot ${readyAttacker.slotIndex} attacked player Guard in slot ${targetGuard.slotIndex}`);
          }
        } else {
          const ok = this.executeAttack(readyAttacker.slotIndex, 'SUPERVISOR');
          if (ok) {
            actionsExecuted++;
            events.push(`AI opponent slot ${readyAttacker.slotIndex} attacked player Supervisor's Player Health directly`);
          }
        }
      }

      // Conclude Operational Action Phase & advance to next player
      this.advancePhase(); // -> CLOCK_OUT (switches to PLAYER, increments turn, increments shiftCap)
      events.push('AI opponent ended turn.');

      // Advance Player through SHIFT_START, SHIFT_BUDGETING, ADMINISTRATIVE_DRAW to OPERATIONAL_ACTION
      while (this.state.activePhase !== 'OPERATIONAL_ACTION' && (this.state.activePlayerSide as string) === 'PLAYER' && !this.state.isMatchFinished) {
        this.advancePhase();
      }
    }

    return {
      actionsExecuted,
      events,
      endedTurn: (this.state.activePlayerSide as string) === 'PLAYER'
    };
  }

  public expediteTicket(ticketId: string) {
    let player = this.state.player;
    let opponent = this.state.opponent;
    const queue: typeof this.state.queue = [];

    for (const t of this.state.queue) {
      if (t.id === ticketId) {
        const turnsRemaining = t.turnsRemaining - 1;
        if (turnsRemaining <= 0) {
          // Expired ticket removed exactly once; enact POLICY into owner's activePolicy slot
          if (t.card.cardType === 'POLICY') {
            if (t.owner === 'PLAYER') {
              player = { ...player, activePolicy: t.card };
            } else {
              opponent = { ...opponent, activePolicy: t.card };
            }
          }
          continue;
        }
        queue.push({
          ...t,
          turnsRemaining,
          priorityLevel: 'EXPEDITED' as const
        });
      } else {
        queue.push(t);
      }
    }

    this.state = {
      ...this.state,
      player,
      opponent,
      queue
    };
    this.notify();
  }

  public promptTargetDecision(prompt: string, source: GameViewCard) {
    this.state = {
      ...this.state,
      pendingDecision: {
        id: `dec-${Date.now()}`,
        title: 'Select Ability Target',
        description: prompt,
        sourceCard: source,
        targetFilter: 'ENEMY_CHARACTER',
        eligibleSlots: [
          { side: 'OPPONENT', slotIndex: 0 },
          { side: 'OPPONENT', slotIndex: 1 },
          { side: 'OPPONENT', slotIndex: 2 },
          { side: 'OPPONENT', slotIndex: 4 }
        ]
      }
    };
    this.notify();
  }

  public resolveDecision(slotIndex: number) {
    this.state = {
      ...this.state,
      pendingDecision: null
    };
    this.notify();
  }
}

export const defaultMockController = new MockGameController();
