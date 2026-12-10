/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Isolated Interactive Guided Tutorial — Data, Narration Scripts & Production VisualGameState Adapter
 *
 * Strictly self-contained tutorial state using Official Set 1 cards and
 * verified engine rules (5 Shift phases, Booking Queue discount & countdown,
 * Guard / Rush / First Responder / Infiltration combat, real ability triggers).
 * Zero coupling to liveGameController, savedDeckService, storyProgressService,
 * archiveStorage, or browser storage.
 */

import { GameViewCard, PlayerStateView, QueueTicketView, TurnPhase, VisualGameState } from '../types';
import { OFFICIAL_SET_1_CARDS } from '../officialSet1';
import type { NarrationStatus } from './tutorialNarration';

export type TutorialFocusArea =
  | 'hero-health'
  | 'hand-card'
  | 'deploy-bay'
  | 'booking-queue'
  | 'combat-lanes'
  | 'ability-showcase'
  | 'shift-and-health'
  | 'completion';

export type TutorialHighlightTarget =
  | 'opponent-hero'
  | 'player-hero'
  | 'battlefield-board'
  | 'hand-tray'
  | 'card-shift-cost'
  | 'card-attack'
  | 'card-health'
  | 'hand-runner'
  | 'open-bay'
  | 'hand-runner-and-bay'
  | 'practice-action'
  | 'shift-crystals'
  | 'booking-queue'
  | 'hand-julian'
  | 'turn-button'
  | 'ready-avery'
  | 'enemy-guard'
  | 'enemy-targets'
  | 'combat-pair'
  | 'board-units'
  | 'ability-triggers'
  | 'player-deck'
  | 'player-discard'
  | 'none';

export interface TutorialHighlightCue {
  atSec: number;
  target: TutorialHighlightTarget;
  label: string;
}

export interface TutorialStepDef {
  id: string;
  stepNumber: number;
  totalSteps: number;
  title: string;
  focusArea: TutorialFocusArea;
  requiresAction: boolean;
  summary: string;
  actionHint: string;
  narrationIntro: string;
  narrationIntroAudio: string;
  narrationComplete?: string;
  narrationCompleteAudio?: string;
  introHighlightCues: readonly TutorialHighlightCue[];
  completeHighlightCues?: readonly TutorialHighlightCue[];
  waitingHighlightTarget: TutorialHighlightTarget;
  waitingHighlightLabel?: string;
  bullets?: string[];
}

export const TUTORIAL_STEPS: readonly TutorialStepDef[] = [
  {
    id: 'welcome',
    stepNumber: 1,
    totalSteps: 8,
    title: 'Welcome to Booking Wars',
    focusArea: 'hero-health',
    requiresAction: false,
    summary:
      'Outsmart the rival Booking Centre team and knock their Player Health from 30 down to 0 before yours runs out.',
    actionHint: 'Look at both Supervisor portraits and the real battlefield below, then click Next to begin.',
    narrationIntro:
      'Welcome to Booking Wars. Your goal is to reduce your opponent’s Player Health from 30 down to 0 while protecting your own. Let’s take a quick tour right on the real battlefield.',
    narrationIntroAudio: '/assets/audio/tutorial/01-welcome-intro.mp3',
    introHighlightCues: [
      { atSec: 0.0, target: 'battlefield-board', label: 'Battlefield' },
      { atSec: 2.0, target: 'opponent-hero', label: 'Opponent Player Health' },
      { atSec: 6.3, target: 'player-hero', label: 'Your Player Health' },
      { atSec: 8.5, target: 'battlefield-board', label: 'Real Battlefield' },
    ],
    waitingHighlightTarget: 'none',
    bullets: [
      'Each team starts at 30 Player Health with a 30-card roster.',
      'Manage your Shift budget, deploy crew, and time your Booking Queue.',
    ],
  },
  {
    id: 'understanding-cards',
    stepNumber: 2,
    totalSteps: 8,
    title: 'Understanding Your Cards',
    focusArea: 'hand-card',
    requiresAction: true,
    summary:
      'Each card shows its name, Shift cost in the top-left crystal, Attack on the bottom-left, Health on the bottom-right, and its ability box.',
    actionHint: 'Click Cage Barcode Runner in your hand at the bottom (or inspect it) to check its stats and ability.',
    narrationIntro:
      'These are the cards in your hand. The top-left crystal is Shift cost, bottom-left is Attack, and bottom-right is Health. Click Cage Barcode Runner in your hand now to take a closer look.',
    narrationIntroAudio: '/assets/audio/tutorial/02-understanding-cards-intro.mp3',
    narrationComplete:
      'Nice! Cage Barcode Runner costs 2 Shift, has 2 Attack and 2 Health, and draws a card when it deploys. Click Next when you are ready.',
    narrationCompleteAudio: '/assets/audio/tutorial/02-understanding-cards-complete.mp3',
    introHighlightCues: [
      { atSec: 0.0, target: 'hand-tray', label: 'Your Hand' },
      { atSec: 2.1, target: 'card-shift-cost', label: 'Shift Cost Crystal' },
      { atSec: 4.6, target: 'card-attack', label: 'Attack Stat' },
      { atSec: 6.2, target: 'card-health', label: 'Health Stat' },
      { atSec: 8.0, target: 'hand-runner', label: 'Cage Barcode Runner' },
    ],
    completeHighlightCues: [
      { atSec: 0.0, target: 'hand-runner', label: 'Cage Barcode Runner' },
      { atSec: 2.4, target: 'card-shift-cost', label: '2 Shift Cost' },
      { atSec: 3.6, target: 'card-attack', label: '2 Attack' },
      { atSec: 4.6, target: 'card-health', label: '2 Health' },
      { atSec: 5.8, target: 'hand-runner', label: 'Express Checkout Ability' },
    ],
    waitingHighlightTarget: 'hand-runner',
    waitingHighlightLabel: 'Click Cage Barcode Runner',
    bullets: [
      'Shift Cost: How much Shift you spend to play the card.',
      'Attack & Health: Damage dealt in combat and damage a character can take.',
    ],
  },
  {
    id: 'playing-card',
    stepNumber: 3,
    totalSteps: 8,
    title: 'Playing a Card',
    focusArea: 'deploy-bay',
    requiresAction: true,
    summary:
      'During Operational Action, spend Shift equal to a card’s cost to deploy a Character into an open bay.',
    actionHint: 'Select Cage Barcode Runner in your hand and click an open bay (or click Practice Deploy) to spend 2 Shift.',
    narrationIntro:
      'To play a character during Operational Action, select Cage Barcode Runner from your hand and click an open bay to deploy it for 2 Shift. You can also use the quick Practice Deploy button.',
    narrationIntroAudio: '/assets/audio/tutorial/03-playing-card-intro.mp3',
    narrationComplete:
      'Great deployment! Your Shift dropped from 4 to 2, Express Checkout drew a card, and new recruits rest until your next Shift unless they have Rush or First Responder.',
    narrationCompleteAudio: '/assets/audio/tutorial/03-playing-card-complete.mp3',
    introHighlightCues: [
      { atSec: 0.0, target: 'hand-runner', label: 'Cage Barcode Runner' },
      { atSec: 4.8, target: 'open-bay', label: 'Open Battlefield Bay' },
      { atSec: 6.7, target: 'shift-crystals', label: 'Shift Budget' },
      { atSec: 8.2, target: 'practice-action', label: 'Practice Deploy Button' },
    ],
    completeHighlightCues: [
      { atSec: 0.0, target: 'open-bay', label: 'Deployed Recruit' },
      { atSec: 1.6, target: 'shift-crystals', label: 'Shift Spent (4 → 2)' },
      { atSec: 3.9, target: 'hand-tray', label: 'Card Drawn' },
      { atSec: 6.0, target: 'open-bay', label: 'Resting (On Break)' },
    ],
    waitingHighlightTarget: 'hand-runner-and-bay',
    waitingHighlightLabel: 'Select Runner & Open Bay',
    bullets: [
      'New characters rest (On Break) until your next Shift Start unless they have Rush or First Responder.',
      'Equipment attaches onto a friendly character on the battlefield; Incidents resolve right away; Policies stay active.',
    ],
  },
  {
    id: 'booking-queue',
    stepNumber: 4,
    totalSteps: 8,
    title: 'The Booking Queue',
    focusArea: 'booking-queue',
    requiresAction: true,
    summary:
      'Reserve eligible cards for 1 to 4 turns (up to 3 queue slots) at a 1-Shift discount per turn queued, minimum 1 Shift.',
    actionHint: 'Select Prof Julian Vance and click Reserve in the Booking Queue bar, or use Reserve & Tick Shift Start below.',
    narrationIntro:
      'This conveyor belt in the middle is the Booking Queue. You can reserve cards for 1 to 4 turns at a 1-Shift discount per turn queued. Go ahead and reserve Prof Julian Vance, then tick Shift Start to see a ticket arrive.',
    narrationIntroAudio: '/assets/audio/tutorial/04-booking-queue-intro.mp3',
    narrationComplete:
      'Well planned! Every Shift Start lowers queue timers by 1 turn, and once a ticket hits zero it enters play automatically.',
    narrationCompleteAudio: '/assets/audio/tutorial/04-booking-queue-complete.mp3',
    introHighlightCues: [
      { atSec: 0.0, target: 'booking-queue', label: 'Booking Queue Conveyor' },
      { atSec: 8.4, target: 'hand-julian', label: 'Prof Julian Vance' },
      { atSec: 11.3, target: 'turn-button', label: 'Shift Start / Next Phase' },
    ],
    completeHighlightCues: [
      { atSec: 0.0, target: 'booking-queue', label: 'Queue Countdown & Arrival' },
    ],
    waitingHighlightTarget: 'booking-queue',
    waitingHighlightLabel: 'Booking Queue',
    bullets: [
      'Each Shift Start reduces every reservation timer by 1 turn.',
      'When a ticket hits 0, that card deploys or triggers automatically—helping you field big cards ahead of schedule.',
    ],
  },
  {
    id: 'combat',
    stepNumber: 5,
    totalSteps: 8,
    title: 'Combat',
    focusArea: 'combat-lanes',
    requiresAction: true,
    summary:
      'Ready characters can attack enemy characters or Player Health, dealing Attack to each other’s Health at the same time.',
    actionHint: 'Select your ready Avery Chen (3/6) and attack enemy Guard Evelyn Frost (4/5), or click Sample Attack vs Guard.',
    narrationIntro:
      'Time for combat. Ready characters glow green. Because Evelyn Frost has Front Desk Guard, you must attack her before hitting other enemies or Player Health. Select Avery Chen and attack Evelyn Frost now.',
    narrationIntroAudio: '/assets/audio/tutorial/05-combat-intro.mp3',
    narrationComplete:
      'Clean clash! Both characters dealt their Attack to each other’s Health, and any character reaching zero Health clocks out to the Breakroom.',
    narrationCompleteAudio: '/assets/audio/tutorial/05-combat-complete.mp3',
    introHighlightCues: [
      { atSec: 0.0, target: 'ready-avery', label: 'Ready Character (Avery Chen)' },
      { atSec: 3.5, target: 'enemy-guard', label: 'Front Desk Guard (Evelyn Frost)' },
      { atSec: 7.4, target: 'enemy-targets', label: 'Other Enemies & Player Health' },
      { atSec: 10.1, target: 'combat-pair', label: 'Avery Chen → Evelyn Frost' },
    ],
    completeHighlightCues: [
      { atSec: 0.0, target: 'combat-pair', label: 'Simultaneous Combat Clash' },
      { atSec: 4.7, target: 'player-discard', label: 'Breakroom (Discard)' },
    ],
    waitingHighlightTarget: 'combat-pair',
    waitingHighlightLabel: 'Attack Evelyn Frost with Avery Chen',
    bullets: [
      'When a character hits 0 Health, it clocks out to the Breakroom.',
      'Front Desk Guard must be attacked first before other targets—unless your attacker has Infiltration.',
    ],
  },
  {
    id: 'card-abilities',
    stepNumber: 6,
    totalSteps: 8,
    title: 'Card Abilities',
    focusArea: 'ability-showcase',
    requiresAction: true,
    summary:
      'Booking Centre cards carry triggered abilities that fire at specific game moments printed right on the card.',
    actionHint: 'Click any card on the board or choose one of the three trigger previews below (On Deploy, On Damage Taken, On Clock-Out).',
    narrationIntro:
      'Many cards trigger special abilities On Play, On Deploy, On Attack, On Damage Taken, At Start of Shift, or On Clock-Out. Click a card trigger button or inspect a unit on the board to preview how it works.',
    narrationIntroAudio: '/assets/audio/tutorial/06-card-abilities-intro.mp3',
    narrationComplete:
      'Exactly right—reading ability triggers before committing your Shift lets you chain powerful combos across turns.',
    narrationCompleteAudio: '/assets/audio/tutorial/06-card-abilities-complete.mp3',
    introHighlightCues: [
      { atSec: 0.0, target: 'board-units', label: 'Cards with Triggered Abilities' },
      { atSec: 9.2, target: 'ability-triggers', label: 'Ability Trigger Previews' },
      { atSec: 11.0, target: 'board-units', label: 'Board Characters' },
    ],
    completeHighlightCues: [
      { atSec: 0.0, target: 'board-units', label: 'Triggered Ability Combos' },
    ],
    waitingHighlightTarget: 'ability-triggers',
    waitingHighlightLabel: 'Preview an Ability Trigger',
    bullets: [
      'On Play (from hand), On Deploy (entering play), Start of Shift.',
      'On Attack, On Damage Taken, and On Clock-Out (when defeated to the Breakroom).',
    ],
  },
  {
    id: 'shift-and-health',
    stepNumber: 7,
    totalSteps: 8,
    title: 'Your Shift and Player Health',
    focusArea: 'shift-and-health',
    requiresAction: true,
    summary:
      'Every turn moves through 5 phases, increasing your max Shift by +1 (up to 10) and refilling Shift during Shift Budgeting.',
    actionHint: 'Click Next Phase / End Turn on the right side of the board (or Advance Sample Phase above) to watch phases and Shift refill.',
    narrationIntro:
      'On the right side of the counter are your Shift crystals and Turn button. Every turn runs through 5 phases, growing your maximum Shift up to 10 and refilling it during Shift Budgeting. Click Next Phase now.',
    narrationIntroAudio: '/assets/audio/tutorial/07-shift-and-health-intro.mp3',
    narrationComplete:
      'You’ve got the rhythm! Keep an eye on your deck too—drawing from an empty deck deals burnout damage to your Player Health.',
    narrationCompleteAudio: '/assets/audio/tutorial/07-shift-and-health-complete.mp3',
    introHighlightCues: [
      { atSec: 0.0, target: 'shift-crystals', label: 'Shift Crystals' },
      { atSec: 2.7, target: 'turn-button', label: 'Turn / Next Phase Button' },
      { atSec: 6.4, target: 'shift-crystals', label: 'Shift Capacity & Refill' },
      { atSec: 11.2, target: 'turn-button', label: 'Click Next Phase' },
    ],
    completeHighlightCues: [
      { atSec: 0.0, target: 'turn-button', label: 'Turn Phases' },
      { atSec: 1.6, target: 'player-deck', label: 'Your Deck' },
      { atSec: 4.9, target: 'player-hero', label: 'Your Player Health' },
    ],
    waitingHighlightTarget: 'turn-button',
    waitingHighlightLabel: 'Click Next Phase',
    bullets: [
      '5 Phases: Shift Start → Shift Budgeting → Admin Draw → Operational Action → Clock Out.',
      'Drawing from an empty deck deals burnout damage to your Player Health; 0 Player Health ends the match immediately.',
    ],
  },
  {
    id: 'ready-to-play',
    stepNumber: 8,
    totalSteps: 8,
    title: "You're Ready to Play!",
    focusArea: 'completion',
    requiresAction: false,
    summary:
      'You now know the essentials of BOOKING WARS—manage your hand, plan ahead with the Booking Queue, and control the counter.',
    actionHint: 'Replay the walkthrough anytime from How to Play, or click Return to Game to start a real match.',
    narrationIntro:
      'And that covers the essentials! Manage your cards, plan your Booking Queue, choose smart attacks, and protect your Player Health. You’re ready to take over the Booking Centre!',
    narrationIntroAudio: '/assets/audio/tutorial/08-ready-to-play-intro.mp3',
    introHighlightCues: [{ atSec: 0.0, target: 'none', label: '' }],
    waitingHighlightTarget: 'none',
    bullets: [
      'Manage your cards and Shift budget each turn.',
      'Plan your Booking Queue reservations early for discounted power.',
      'Choose your attacks carefully around Front Desk Guards.',
      'Time On Deploy, On Attack, On Damage Taken, and On Clock-Out abilities.',
      'Protect your 30 Player Health while pressuring your opponent.',
    ],
  },
] as const;

/**
 * Resolves the active UI highlight target & display label for the current tutorial
 * narration clip position and action state.
 */
export function resolveActiveTutorialCue(
  step: TutorialStepDef,
  clipPhase: 'intro' | 'complete',
  status: NarrationStatus,
  currentTimeSec: number,
  isActionDone: boolean
): { target: TutorialHighlightTarget; label: string | null } {
  if (status === 'speaking' || status === 'paused') {
    const cues =
      clipPhase === 'complete' && step.completeHighlightCues?.length
        ? step.completeHighlightCues
        : step.introHighlightCues;
    const clampedTime = Math.max(0, Number.isFinite(currentTimeSec) ? currentTimeSec : 0);
    let activeCue = cues[0];
    for (const cue of cues) {
      if (cue.atSec <= clampedTime) {
        activeCue = cue;
      } else {
        break;
      }
    }
    if (activeCue) {
      return {
        target: activeCue.target,
        label: activeCue.label || null,
      };
    }
  }

  if (!isActionDone && step.requiresAction) {
    return {
      target: step.waitingHighlightTarget,
      label: step.waitingHighlightLabel ?? null,
    };
  }

  return { target: 'none', label: null };
}

export const TUTORIAL_PHASE_SEQUENCE: readonly TurnPhase[] = [
  'SHIFT_START',
  'SHIFT_BUDGETING',
  'ADMINISTRATIVE_DRAW',
  'OPERATIONAL_ACTION',
  'CLOCK_OUT',
];

export const TUTORIAL_PHASE_LABELS: Record<TurnPhase, string> = {
  SHIFT_START: '1. Shift Start (Ready units & tick Queue)',
  SHIFT_BUDGETING: '2. Shift Budgeting (+1 max Shift & refill)',
  ADMINISTRATIVE_DRAW: '3. Admin Draw (Draw 1 card)',
  OPERATIONAL_ACTION: '4. Operational Action (Play, queue & attack)',
  CLOCK_OUT: '5. Clock Out (End turn & pass priority)',
};

export interface TutorialSandboxState {
  player: PlayerStateView;
  opponent: PlayerStateView;
  handCards: GameViewCard[];
  inspectedCardId: string | null;
  playerBay1Card: GameViewCard | null;
  playerDeployedSlotIndex: number | null;
  deployedFromHand: boolean;
  readyAttacker: GameViewCard;
  helenaShowcaseCard: GameViewCard;
  enemyGuard: GameViewCard;
  enemyCourier: GameViewCard;
  combatResolved: boolean;
  combatPopupPlayer: string | null;
  combatPopupEnemy: string | null;
  queueTickets: QueueTicketView[];
  reservedJulian: boolean;
  queueArrivedCount: number;
  selectedAbilityDemoId: string | null;
  abilityPreviewCue: string | null;
  activePhaseIndex: number;
  sampleTurnNumber: number;
  sampleShiftAvailable: number;
  sampleShiftCapacity: number;
  phaseDemoStepsCompleted: number;
}

export function buildTutorialCardView(officialId: string, overrides?: Partial<GameViewCard>): GameViewCard {
  const def = OFFICIAL_SET_1_CARDS.find((c) => c.playableCardId === officialId) ?? OFFICIAL_SET_1_CARDS[0];
  const keywords = Array.isArray(def.keywords) ? [...def.keywords] : [];
  return {
    id: `tut-${def.playableCardId}`,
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
    keywords,
    isGuard: def.cardType === 'CHARACTER' && keywords.some((k) => k.toLowerCase().includes('guard')),
    abilityId: def.abilityId ?? undefined,
    abilityName: def.abilityName ?? undefined,
    abilityDesc: def.abilityDesc ?? undefined,
    flavor: def.flavor,
    avatarGradient: 'from-amber-600 to-amber-900',
    iconName: def.cardType === 'EQUIPMENT' ? 'Shield' : 'Wrench',
    ...overrides,
  };
}

export const TUTORIAL_ABILITY_SHOWCASE_CARDS: readonly {
  id: string;
  triggerLabel: string;
  demoFeedback: string;
  card: GameViewCard;
}[] = [
  {
    id: 'on-deploy',
    triggerLabel: 'On Deploy',
    demoFeedback: 'Express Checkout fires when entering play (from hand or Queue): Drew +1 card!',
    card: buildTutorialCardView('bw-s1-006'),
  },
  {
    id: 'on-damage',
    triggerLabel: 'On Damage Taken',
    demoFeedback: 'Rapid Return fires when the equipped host takes damage: Dealt 1 damage back to attacker!',
    card: buildTutorialCardView('bw-s1-015'),
  },
  {
    id: 'on-clock-out',
    triggerLabel: 'On Clock-Out',
    demoFeedback: 'NO shift coverage fires at 0 Health: Dealt 2 damage to a random enemy character!',
    card: buildTutorialCardView('bw-s1-009'),
  },
];

export function createInitialTutorialSandboxState(): TutorialSandboxState {
  const runner = buildTutorialCardView('bw-s1-006', { id: 'tut-hand-runner' });
  const julian = buildTutorialCardView('bw-s1-008', { id: 'tut-hand-julian' });
  const flightCase = buildTutorialCardView('bw-s1-015', { id: 'tut-hand-flightcase' });

  return {
    player: {
      id: 'tut-player',
      name: 'Avery Chen (Your Desk)',
      title: 'Floor Coordinator',
      department: 'TECH',
      avatarGradient: 'from-amber-600 via-amber-700 to-amber-900',
      playerHealth: 30,
      maxPlayerHealth: 30,
      morale: 30,
      maxMorale: 30,
      shiftAvailable: 5,
      shiftCap: 5,
      hand: [runner, julian, flightCase],
      deckCount: 24,
      discardCount: 2,
      battlefield: [],
      activePolicy: null,
    },
    opponent: {
      id: 'tut-opponent',
      name: 'Marcus Vance (Rival Desk)',
      title: 'Systems Architect',
      department: 'ADMIN',
      avatarGradient: 'from-rose-700 via-rose-800 to-red-950',
      playerHealth: 30,
      maxPlayerHealth: 30,
      morale: 30,
      maxMorale: 30,
      shiftAvailable: 5,
      shiftCap: 5,
      hand: [],
      deckCount: 22,
      discardCount: 3,
      battlefield: [],
      activePolicy: null,
    },
    handCards: [runner, julian, flightCase],
    inspectedCardId: null,
    playerBay1Card: null,
    playerDeployedSlotIndex: null,
    deployedFromHand: false,
    readyAttacker: buildTutorialCardView('bw-s1-001', {
      id: 'tut-board-avery',
      isExhausted: false,
      isGuard: true,
    }),
    helenaShowcaseCard: buildTutorialCardView('bw-s1-009', {
      id: 'tut-board-helena',
      isExhausted: true,
    }),
    enemyGuard: buildTutorialCardView('bw-s1-003', {
      id: 'tut-board-evelyn',
      isGuard: true,
    }),
    enemyCourier: buildTutorialCardView('bw-s1-007', {
      id: 'tut-board-courier',
    }),
    combatResolved: false,
    combatPopupPlayer: null,
    combatPopupEnemy: null,
    queueTickets: [
      {
        id: 'tut-q-existing',
        ticketNumber: '#BK-104',
        card: buildTutorialCardView('bw-s1-011', { id: 'tut-q-cstand' }),
        turnsRemaining: 2,
        owner: 'PLAYER',
        priorityLevel: 'STANDARD',
      },
    ],
    reservedJulian: false,
    queueArrivedCount: 0,
    selectedAbilityDemoId: null,
    abilityPreviewCue: null,
    activePhaseIndex: 3, // OPERATIONAL_ACTION
    sampleTurnNumber: 5,
    sampleShiftAvailable: 5,
    sampleShiftCapacity: 5,
    phaseDemoStepsCompleted: 0,
  };
}

export function applyTutorialInspectHandCard(
  prev: TutorialSandboxState,
  cardId: string
): TutorialSandboxState {
  return {
    ...prev,
    inspectedCardId: cardId,
  };
}

export function applyTutorialDeployCard(
  prev: TutorialSandboxState,
  targetSlotIndex: number = 0
): TutorialSandboxState {
  if (prev.deployedFromHand) return prev;
  const runner = prev.handCards.find((c) => c.id === 'tut-hand-runner');
  if (!runner) return prev;
  // Occupied slots in tutorial battlefield are 1 (Avery) and 2 (Helena)
  const safeSlot = targetSlotIndex === 1 || targetSlotIndex === 2 ? 0 : Math.max(0, Math.min(4, targetSlotIndex));
  const deployedUnit: GameViewCard = {
    ...runner,
    id: 'tut-board-runner',
    isExhausted: true, // Enters resting (no Rush)
  };
  const nextShift = Math.max(0, prev.player.shiftAvailable - runner.shiftCost);
  return {
    ...prev,
    deployedFromHand: true,
    playerBay1Card: deployedUnit,
    playerDeployedSlotIndex: safeSlot,
    handCards: prev.handCards.filter((c) => c.id !== 'tut-hand-runner'),
    player: {
      ...prev.player,
      shiftAvailable: nextShift,
    },
  };
}

export function applyTutorialReserveCard(prev: TutorialSandboxState): TutorialSandboxState {
  if (prev.reservedJulian || prev.queueTickets.length >= 3) return prev;
  const julian = prev.handCards.find((c) => c.id === 'tut-hand-julian') ?? buildTutorialCardView('bw-s1-008');
  const queueTicket: QueueTicketView = {
    id: 'tut-q-julian',
    ticketNumber: '#BK-205',
    card: julian,
    turnsRemaining: 1,
    owner: 'PLAYER',
    priorityLevel: 'EXPEDITED',
  };
  return {
    ...prev,
    reservedJulian: true,
    handCards: prev.handCards.filter((c) => c.id !== 'tut-hand-julian'),
    queueTickets: [...prev.queueTickets, queueTicket],
  };
}

export function applyTutorialQueueTick(prev: TutorialSandboxState): TutorialSandboxState {
  if (prev.queueTickets.length === 0) return prev;
  const nextTickets: QueueTicketView[] = [];
  let arrived = prev.queueArrivedCount;
  for (const ticket of prev.queueTickets) {
    const remaining = ticket.turnsRemaining - 1;
    if (remaining <= 0) {
      arrived += 1;
    } else {
      nextTickets.push({
        ...ticket,
        turnsRemaining: remaining,
        priorityLevel: remaining === 1 ? 'EXPEDITED' : ticket.priorityLevel,
      });
    }
  }
  return {
    ...prev,
    queueTickets: nextTickets,
    queueArrivedCount: arrived,
  };
}

export function applyTutorialSampleClash(prev: TutorialSandboxState): TutorialSandboxState {
  if (prev.combatResolved) return prev;
  const attackerAtk = prev.readyAttacker.attack ?? prev.readyAttacker.efficiency;
  const guardAtk = prev.enemyGuard.attack ?? prev.enemyGuard.efficiency;
  const nextAttackerHp = Math.max(0, (prev.readyAttacker.health ?? prev.readyAttacker.stamina) - guardAtk);
  const nextGuardHp = Math.max(0, (prev.enemyGuard.health ?? prev.enemyGuard.stamina) - attackerAtk);

  return {
    ...prev,
    combatResolved: true,
    combatPopupPlayer: `-${guardAtk}`,
    combatPopupEnemy: `-${attackerAtk}`,
    readyAttacker: {
      ...prev.readyAttacker,
      health: nextAttackerHp,
      stamina: nextAttackerHp,
      isExhausted: true,
    },
    enemyGuard: {
      ...prev.enemyGuard,
      health: nextGuardHp,
      stamina: nextGuardHp,
    },
  };
}

export function applyTutorialAbilityDemo(
  prev: TutorialSandboxState,
  demoId: string
): TutorialSandboxState {
  const entry = TUTORIAL_ABILITY_SHOWCASE_CARDS.find((item) => item.id === demoId);
  if (!entry) return prev;
  return {
    ...prev,
    selectedAbilityDemoId: entry.id,
    abilityPreviewCue: entry.demoFeedback,
  };
}

export function applyTutorialAdvancePhase(prev: TutorialSandboxState): TutorialSandboxState {
  const nextIndex = (prev.activePhaseIndex + 1) % TUTORIAL_PHASE_SEQUENCE.length;
  const nextTurn = nextIndex === 0 ? prev.sampleTurnNumber + 1 : prev.sampleTurnNumber;
  let nextCap = prev.sampleShiftCapacity;
  let nextShift = prev.sampleShiftAvailable;
  if (TUTORIAL_PHASE_SEQUENCE[nextIndex] === 'SHIFT_BUDGETING') {
    nextCap = Math.min(10, prev.sampleShiftCapacity + 1);
    nextShift = nextCap;
  }
  return {
    ...prev,
    activePhaseIndex: nextIndex,
    sampleTurnNumber: nextTurn,
    sampleShiftCapacity: nextCap,
    sampleShiftAvailable: nextShift,
    phaseDemoStepsCompleted: prev.phaseDemoStepsCompleted + 1,
  };
}

/**
 * Adapts the isolated TutorialSandboxState into a complete VisualGameState consumed
 * directly by production <BattlefieldScreen /> (both 2D and 3D renderers).
 */
export function buildTutorialVisualGameState(
  sandbox: TutorialSandboxState,
  stepId: string
): VisualGameState {
  const isPhaseStep = stepId === 'shift-and-health';
  const shiftAvailable = isPhaseStep ? sandbox.sampleShiftAvailable : sandbox.player.shiftAvailable;
  const shiftCap = isPhaseStep ? sandbox.sampleShiftCapacity : sandbox.player.shiftCap;
  const activePhase = isPhaseStep
    ? TUTORIAL_PHASE_SEQUENCE[sandbox.activePhaseIndex] ?? 'OPERATIONAL_ACTION'
    : 'OPERATIONAL_ACTION';

  const deploySlot = sandbox.playerDeployedSlotIndex ?? 0;
  const playerBattlefield = [0, 1, 2, 3, 4].map((slotIndex) => {
    if (sandbox.playerBay1Card && slotIndex === deploySlot) {
      return { slotIndex, character: sandbox.playerBay1Card };
    }
    if (slotIndex === 1) {
      return { slotIndex, character: sandbox.readyAttacker };
    }
    if (slotIndex === 2) {
      return { slotIndex, character: sandbox.helenaShowcaseCard };
    }
    return { slotIndex, character: null };
  });

  const opponentBattlefield = [0, 1, 2, 3, 4].map((slotIndex) => {
    if (slotIndex === 1) {
      return { slotIndex, character: sandbox.enemyGuard };
    }
    if (slotIndex === 2) {
      return { slotIndex, character: sandbox.enemyCourier };
    }
    return { slotIndex, character: null };
  });

  const activeAbilityDemo = sandbox.selectedAbilityDemoId
    ? TUTORIAL_ABILITY_SHOWCASE_CARDS.find((a) => a.id === sandbox.selectedAbilityDemoId)
    : undefined;
  const demoAbilityName = activeAbilityDemo?.card?.abilityName || activeAbilityDemo?.triggerLabel || 'Ability Trigger';
  const recentAbilityTriggers = activeAbilityDemo
    ? [
        {
          id: `tut-trig-${sandbox.selectedAbilityDemoId}`,
          abilityName: demoAbilityName,
          eventText: sandbox.abilityPreviewCue || '',
          ownerSide: 'PLAYER' as const,
          slotIndex: sandbox.selectedAbilityDemoId === 'on-clock-out' ? 2 : 1,
          turn: sandbox.sampleTurnNumber,
          summaryText:
            activeAbilityDemo.triggerLabel && activeAbilityDemo.triggerLabel !== demoAbilityName
              ? activeAbilityDemo.triggerLabel
              : undefined,
          category: 'BUFF' as const,
        },
      ]
    : [];

  return {
    matchId: 'bw-tutorial-sandbox',
    battlefieldTheme: 'FILM_STUDIO',
    turnNumber: isPhaseStep ? sandbox.sampleTurnNumber : 4,
    activePhase,
    activePlayerSide: 'PLAYER',
    player: {
      ...sandbox.player,
      shiftAvailable,
      shiftCap,
      hand: sandbox.handCards,
      battlefield: playerBattlefield,
    },
    opponent: {
      ...sandbox.opponent,
      battlefield: opponentBattlefield,
    },
    queue: sandbox.queueTickets,
    pendingDecision: null,
    recentCombatLog: sandbox.combatResolved
      ? [
          {
            id: 'tut-log-clash',
            turn: 4,
            timestamp: 'Practice',
            attackerName: sandbox.readyAttacker.name,
            attackerPlayer: 'PLAYER',
            targetName: sandbox.enemyGuard.name,
            damage: sandbox.readyAttacker.attack ?? sandbox.readyAttacker.efficiency,
            counterDamage: sandbox.enemyGuard.attack ?? sandbox.enemyGuard.efficiency,
            isDirectAttack: false,
          },
        ]
      : [],
    recentAbilityTriggers,
    isMatchFinished: false,
    winner: null,
  };
}
