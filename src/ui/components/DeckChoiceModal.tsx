import React from 'react';
import { Calendar, Check } from 'lucide-react';
import { GameViewCard, PendingDecisionView } from '../types';
import { CardView } from './CardView';

interface DeckChoiceModalProps {
  pendingDecision: PendingDecisionView;
  onSelectCard: (instanceId: string) => void;
}

export const DeckChoiceModal: React.FC<DeckChoiceModalProps> = ({
  pendingDecision,
  onSelectCard,
}) => {
  const candidates: GameViewCard[] = pendingDecision.candidateCards || [];
  if (candidates.length === 0) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={pendingDecision.title || 'Check the Schedule'}
      data-testid="deck-choice-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-[#1e1813] border-2 border-amber-500/60 shadow-2xl p-6 space-y-5">
        <div className="flex items-center gap-3 border-b border-amber-800/40 pb-3">
          <div className="w-10 h-10 rounded-xl bg-amber-950/80 border border-amber-500/50 flex items-center justify-center text-amber-300 shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[10px] font-black uppercase tracking-widest text-amber-400">
              Deck Forecast Selection
            </div>
            <h2 className="text-lg font-black text-[#fdf7ec]">
              {pendingDecision.title || 'Check the Schedule'}
            </h2>
            <p className="text-xs text-amber-200/80">
              {pendingDecision.description ||
                'Choose 1 card to add to your hand. The other card goes to the bottom of your deck.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-6 py-2">
          {candidates.map((card) => (
            <div key={card.id} className="flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={() => onSelectCard(card.id)}
                className="group relative rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400 transition-transform hover:scale-105 cursor-pointer"
              >
                <CardView card={card} size="standard" isInteractable={false} />
              </button>
              <button
                type="button"
                onClick={() => onSelectCard(card.id)}
                className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Add to Hand
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
