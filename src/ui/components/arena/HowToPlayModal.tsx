/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase M2 — Player-Facing Quick Rules Modal (HowToPlayModal)
 *
 * Built directly on DS-1 ArenaModal, ArenaPanel, ArenaStatusBadge, and ArenaButton.
 * Displays all seven canonical player-facing instructional topics one at a time
 * inside a single clean stepped card with Back / Next controls and clickable step
 * indicators, paired with the Interactive Guided Tutorial entry point.
 */

import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Flag,
  Heart,
  Layers,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { ArenaModal } from '../ui/ArenaModal';
import { ArenaPanel } from '../ui/ArenaPanel';
import { ArenaButton } from '../ui/ArenaButton';
import { ArenaStatusBadge } from '../ui/ArenaStatusBadge';

export interface HowToPlayModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStartTutorial?: () => void;
  initialTopicIndex?: number;
}

export interface RuleTopic {
  id: string;
  number: string;
  title: string;
  badge: string;
  icon: React.ReactNode;
  summary: string;
  points: string[];
}

export const HOW_TO_PLAY_TOPICS: RuleTopic[] = [
  {
    id: 'objective',
    number: '01',
    title: 'Objective and Winning',
    badge: 'Victory Goal',
    icon: <Trophy className="w-4 h-4" aria-hidden="true" />,
    summary:
      'Outmaneuver the rival Booking Centre team by deploying staff, gear, and directives to control the shift.',
    points: [
      'Each side starts with 30 Player Health and a 30-card roster led by 1 Supervisor.',
      'Reduce your opponent’s Player Health to 0 before yours runs out to win control of the Booking Centre.',
    ],
  },
  {
    id: 'turns-phases',
    number: '02',
    title: 'Turns and Phases',
    badge: '5 Shift Phases',
    icon: <Clock className="w-4 h-4" aria-hidden="true" />,
    summary: 'Every shift follows five structured phases in order:',
    points: [
      'Shift Start: Ready your characters on the battlefield and advance Booking Queue countdowns.',
      'Shift Budgeting: Increase your maximum Shift capacity (up to 10) and refill your Shift budget.',
      'Administrative Draw: Draw 1 card from your deck (hand limit is 8; drawing from an empty deck causes burnout damage).',
      'Operational Action: Your main phase to play cards, attach Equipment, reserve to the Booking Queue, and declare attacks.',
      'Clock Out: End-of-turn effects resolve and the shift passes to your opponent.',
    ],
  },
  {
    id: 'playing-cards',
    number: '03',
    title: 'Playing and Deploying Cards',
    badge: '4 Card Types',
    icon: <Layers className="w-4 h-4" aria-hidden="true" />,
    summary: 'Spend Shift equal to a card’s cost during Operational Action to put it into play:',
    points: [
      'Characters deploy to open battlefield bays to fight and trigger shift abilities.',
      'Equipment attaches directly to a friendly Character on the battlefield to boost stats or grant perks.',
      'Incidents trigger an immediate disruption and then move to the Breakroom.',
      'Policies establish ongoing Booking Centre rules until replaced or cleared.',
      'You can also reserve eligible cards into the Booking Queue so they arrive on a future shift.',
    ],
  },
  {
    id: 'combat',
    number: '04',
    title: 'Attacking and Defending',
    badge: 'Combat Rules',
    icon: <Swords className="w-4 h-4" aria-hidden="true" />,
    summary: 'Ready characters can attack opposing characters or strike the opponent’s Player Health directly.',
    points: [
      'Newly deployed characters rest (On Break) until your next Shift Start unless they have Rush (attack characters immediately) or First Responder (attack characters or Player Health immediately).',
      'Front Desk Guard defenders protect their team—you must attack a Guard character first unless your attacker has Infiltration.',
      'When two characters clash, both deal their Attack damage simultaneously.',
    ],
  },
  {
    id: 'stats',
    number: '05',
    title: 'Attack, Health, and Player Health',
    badge: 'Core Stats',
    icon: <Heart className="w-4 h-4" aria-hidden="true" />,
    summary: 'Keep track of three distinct numbers during every engagement:',
    points: [
      'Attack: How much combat damage a character deals when attacking or defending.',
      'Health: How much damage a character can withstand before being knocked out to the Breakroom. An active Buffer absorbs incoming hits before Health is reduced.',
      'Player Health: Your team’s 30-point match total—protect it with Front Desk Guards and timely counterplays.',
    ],
  },
  {
    id: 'abilities-unique',
    number: '06',
    title: 'Abilities, Effects, and UNIQUE',
    badge: 'Special Rules',
    icon: <Sparkles className="w-4 h-4" aria-hidden="true" />,
    summary: 'Cards carry Booking Centre abilities that trigger on deployment, combat, or shift transitions.',
    points: [
      'Always read a card’s ability box or open the Card Inspector to check targeting requirements and ongoing effects.',
      '★ UNIQUE is a special-attention designation warning that a card has unusual or high-impact rules worth inspecting before playing—it is separate from card rarity, card type, and deck copy limits.',
    ],
  },
  {
    id: 'match-completion',
    number: '07',
    title: 'Completing a Match',
    badge: 'Match Outcome',
    icon: <Flag className="w-4 h-4" aria-hidden="true" />,
    summary: 'The battle ends immediately as soon as either side’s Player Health reaches 0.',
    points: [
      'Victory awards control of the Booking Centre shift and displays the final match summary.',
      'From the end-of-match screen you can return to the Arena Menu, adjust your roster in Deck Builder, or start a new match against any AI difficulty tier.',
    ],
  },
];

function clampTopicIndex(index: number): number {
  return Math.max(0, Math.min(HOW_TO_PLAY_TOPICS.length - 1, index));
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({
  isOpen,
  onClose,
  onStartTutorial,
  initialTopicIndex = 0,
}) => {
  const [topicIndex, setTopicIndex] = useState<number>(() => clampTopicIndex(initialTopicIndex));

  useEffect(() => {
    if (isOpen) {
      setTopicIndex(clampTopicIndex(initialTopicIndex));
    }
  }, [isOpen, initialTopicIndex]);

  const totalTopics = HOW_TO_PLAY_TOPICS.length;
  const activeTopic = HOW_TO_PLAY_TOPICS[topicIndex] ?? HOW_TO_PLAY_TOPICS[0];
  const isFirstTopic = topicIndex === 0;
  const isLastTopic = topicIndex === totalTopics - 1;

  const handlePrev = () => {
    if (isFirstTopic) return;
    setTopicIndex((prev) => clampTopicIndex(prev - 1));
  };

  const handleNext = () => {
    if (isLastTopic) {
      onClose();
      return;
    }
    setTopicIndex((prev) => clampTopicIndex(prev + 1));
  };

  return (
    <ArenaModal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title="How to Play — Quick Rules"
      description="Master the five shift phases, deploy your Booking Centre roster, and reduce the rival team’s Player Health to zero."
      icon={<BookOpen className="w-4 h-4" />}
      closeLabel="Close How to Play"
      footer={
        <ArenaButton variant="secondary" size="md" onClick={onClose} data-testid="how-to-play-close">
          Return to Arena
        </ArenaButton>
      }
    >
      <div className="space-y-4">
        {onStartTutorial && (
          <ArenaPanel
            variant="timber"
            padding="sm"
            data-testid="how-to-play-tutorial-banner"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-1.5">
                  <Compass className="w-4 h-4 shrink-0" style={{ color: 'var(--bw-brass-bright)' }} aria-hidden="true" />
                  <h3
                    className="bw-font-display text-xs sm:text-[13px] font-bold tracking-[0.04em] uppercase"
                    style={{ color: 'var(--bw-text-primary)' }}
                  >
                    Interactive Walkthrough
                  </h3>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--bw-text-secondary)' }}>
                  Learn the basics with a quick interactive walkthrough.
                </p>
              </div>
              <ArenaButton
                variant="primary"
                size="md"
                onClick={onStartTutorial}
                leftIcon={<Compass className="w-4 h-4" aria-hidden="true" />}
                className="shrink-0"
                data-testid="how-to-play-start-tutorial"
              >
                Guided Tutorial
              </ArenaButton>
            </div>
          </ArenaPanel>
        )}

        {/* Single-Box Stepped Rules Reader */}
        <div className="space-y-3" data-testid="how-to-play-topics">
          {/* Compact Step Counter & Clickable Progress Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <span
              data-testid="how-to-play-step-counter"
              className="bw-font-mono text-xs font-bold tracking-wider uppercase"
              style={{ color: 'var(--bw-brass-bright)' }}
            >
              Step {topicIndex + 1} of {totalTopics}
            </span>

            <div className="flex items-center gap-1.5" role="tablist" aria-label="Quick Rules Topics">
              {HOW_TO_PLAY_TOPICS.map((topic, idx) => {
                const isActive = idx === topicIndex;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-current={isActive ? 'step' : undefined}
                    aria-label={`Step ${idx + 1}: ${topic.title}`}
                    title={`${topic.number} — ${topic.title}`}
                    data-testid={`how-to-play-step-tab-${topic.id}`}
                    onClick={() => setTopicIndex(idx)}
                    className={`h-7 min-w-[28px] px-2 rounded-lg text-[11px] font-mono font-bold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-amber-500/25 text-amber-200 border border-amber-400/70 shadow-[0_0_12px_rgba(251,191,36,0.28)]'
                        : 'bg-slate-900/70 text-slate-400 hover:text-amber-200 hover:bg-slate-800/80 border border-slate-700/70'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Single Focused Rule Topic Card */}
          <ArenaPanel
            as="article"
            variant="iron"
            padding="md"
            data-testid="how-to-play-active-topic"
            data-topic-id={activeTopic.id}
            className="min-h-[220px] flex flex-col justify-between"
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="bw-font-mono text-xs font-black shrink-0"
                    style={{ color: 'var(--bw-brass-bright)' }}
                  >
                    {activeTopic.number}
                  </span>
                  <span className="shrink-0" style={{ color: 'var(--bw-brass-bright)' }}>
                    {activeTopic.icon}
                  </span>
                  <h3
                    data-testid="how-to-play-topic-title"
                    className="bw-font-display text-sm sm:text-base font-bold tracking-[0.04em] uppercase leading-snug"
                    style={{ color: 'var(--bw-text-primary)' }}
                  >
                    {activeTopic.title}
                  </h3>
                </div>
                <ArenaStatusBadge status="neutral">{activeTopic.badge}</ArenaStatusBadge>
              </div>

              <p
                className="text-xs sm:text-sm leading-relaxed mb-3"
                style={{ color: 'var(--bw-text-secondary)' }}
              >
                {activeTopic.summary}
              </p>

              <ul
                className="space-y-2 text-xs sm:text-[13px] leading-relaxed list-disc list-inside"
                style={{ color: 'var(--bw-text-primary)' }}
              >
                {activeTopic.points.map((point, i) => (
                  <li key={i} className="opacity-95">
                    {point}
                  </li>
                ))}
              </ul>
            </div>

            {/* Step Back / Next Navigation */}
            <div className="mt-5 pt-3 border-t border-amber-500/15 flex items-center justify-between gap-3">
              <ArenaButton
                variant="secondary"
                size="sm"
                onClick={handlePrev}
                disabled={isFirstTopic}
                leftIcon={<ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />}
                data-testid="how-to-play-prev"
              >
                Back
              </ArenaButton>

              <span className="text-[11px] font-mono text-slate-400 hidden sm:inline">
                {isLastTopic
                  ? 'Final Quick Rules topic'
                  : `Up next: ${HOW_TO_PLAY_TOPICS[topicIndex + 1].title}`}
              </span>

              <ArenaButton
                variant="primary"
                size="sm"
                onClick={handleNext}
                rightIcon={
                  isLastTopic ? (
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  )
                }
                data-testid="how-to-play-next"
              >
                {isLastTopic ? 'Done' : 'Next'}
              </ArenaButton>
            </div>
          </ArenaPanel>
        </div>
      </div>
    </ArenaModal>
  );
};
