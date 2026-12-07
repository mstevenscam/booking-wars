/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Visual Polish Phase V1.1 — Physical Booking Queue Conveyor
 */

import React from 'react';
import { Clock, ArrowRight, Zap, QrCode } from 'lucide-react';
import { QueueTicketView, PendingDecisionView } from '../types';

interface QueueConveyorProps {
  queue: QueueTicketView[];
  pendingDecision?: PendingDecisionView | null;
  onResolvePendingDecision?: (targetInstanceId: string) => boolean;
  onExpediteTicket?: (ticketId: string) => void;
  onInspectCard?: (card: QueueTicketView['card']) => void;
  canQueueSelectedCard?: boolean;
  selectedCardName?: string;
  selectedCardQueueCost?: number;
  onQueueSelectedCard?: () => void;
  onDropCardToQueue?: (cardId: string) => void;
  disruptedTicketId?: string | null;
}

export const QueueConveyor: React.FC<QueueConveyorProps> = React.memo(({
  queue,
  pendingDecision,
  onResolvePendingDecision,
  onExpediteTicket,
  onInspectCard,
  canQueueSelectedCard,
  selectedCardName,
  selectedCardQueueCost,
  onQueueSelectedCard,
  onDropCardToQueue,
  disruptedTicketId = null
}) => {
  return (
    <div
      data-testid="booking-queue-conveyor"
      onDragOver={(e) => {
        if (onDropCardToQueue) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={(e) => {
        if (!onDropCardToQueue) return;
        e.preventDefault();
        const cardId = e.dataTransfer.getData('text/plain');
        if (cardId) {
          onDropCardToQueue(cardId);
        }
      }}
      className="relative w-full bg-gradient-to-r from-stone-950 via-amber-950/70 to-stone-950 border-y-2 border-amber-700/60 rounded-xl py-1 sm:py-1.5 px-2 sm:px-4 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 overflow-visible shadow-2xl"
    >
      {/* Belt texture background animation */}
      <div className="absolute inset-0 conveyor-belt-strip opacity-20 pointer-events-none" />

      {/* Industrial Polished Brass Roller Pin Accents Top & Bottom */}
      <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-amber-700 via-amber-300 to-amber-700 opacity-80 pointer-events-none" />
      <div className="absolute bottom-0 inset-x-0 h-0.5 bg-gradient-to-r from-amber-700 via-amber-300 to-amber-700 opacity-80 pointer-events-none" />

      {/* Conveyor Label & LED Station Tag */}
      <div className="relative z-10 flex flex-wrap items-center gap-1.5 sm:gap-2 sm:pr-3 sm:border-r border-amber-900/60 shrink-0 min-w-0">
        <div className="p-1 sm:p-1.5 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-[0_0_12px_rgba(245,158,11,0.3)] shrink-0">
          <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin [animation-duration:16s]" />
        </div>
        <div className="min-w-0">
          <div className="text-[9px] sm:text-[9.5px] font-black tracking-widest text-amber-200 uppercase flex items-center gap-1.5 font-mono">
            <span>BOOKING QUEUE</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping inline-block pointer-events-none" />
          </div>
          <div className="text-[8px] sm:text-[8.5px] text-amber-400/90 font-mono">
            {queue.length} Active Reservations
          </div>
        </div>
        {canQueueSelectedCard && onQueueSelectedCard && (
          <button
            type="button"
            data-testid="queue-selected-card-button"
            onClick={(e) => { e.stopPropagation(); onQueueSelectedCard(); }}
            className="ml-auto sm:ml-1 px-2 sm:px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 font-mono font-black text-[9px] uppercase tracking-wider shadow-lg border border-amber-200 cursor-pointer transition-all shrink-0"
            title={`Reserve ${selectedCardName || 'selected card'} in Booking Queue (1 turn)`}
          >
            RESERVE ({selectedCardQueueCost ?? 0} SH)
          </button>
        )}
      </div>

      {/* Ticket List Conveyor Belt */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2.5 sm:overflow-x-auto py-0.5">
        {queue.length === 0 ? (
          <div className="text-[10.5px] sm:text-xs text-amber-200/60 italic py-0.5 font-serif whitespace-normal leading-snug">
            Booking Queue is clear. No gear reservations pending arrival.
          </div>
        ) : (
          queue.map((ticket, index) => {
            const isExpedited = ticket.priorityLevel === 'EXPEDITED' || ticket.turnsRemaining <= 1;
            const isPlayer = ticket.owner === 'PLAYER';
            const isEligibleTarget = Boolean(
              pendingDecision?.eligibleTicketIds?.includes(ticket.id)
            );

            return (
              <div
                key={ticket.id}
                data-queue-ticket-id={ticket.id}
                tabIndex={isEligibleTarget ? 0 : undefined}
                onKeyDown={(e) => {
                  if (isEligibleTarget && onResolvePendingDecision && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    e.stopPropagation();
                    onResolvePendingDecision(ticket.id);
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isEligibleTarget && onResolvePendingDecision) {
                    onResolvePendingDecision(ticket.id);
                  }
                }}
                className={`relative shrink-0 flex items-center gap-2 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl border transition-all duration-200 card-tactile-depth group
                  ${isPlayer 
                    ? 'bg-gradient-to-b from-stone-900 to-amber-950/80 border-amber-500/60 hover:border-amber-400 shadow-[0_4px_10px_rgba(0,0,0,0.6)]' 
                    : 'bg-gradient-to-b from-stone-900 to-rose-950/80 border-rose-500/60 hover:border-rose-400 shadow-[0_4px_10px_rgba(0,0,0,0.6)]'
                  }
                  ${isExpedited ? 'ring-2 ring-amber-400/80 shadow-[0_0_16px_rgba(245,158,11,0.4)]' : ''}
                  ${isEligibleTarget ? 'ring-4 ring-amber-400 border-amber-300 shadow-[0_0_24px_rgba(245,158,11,0.9)] animate-pulse cursor-pointer' : ''}
                  ${disruptedTicketId === ticket.id ? 'ring-4 ring-rose-400 border-rose-300 anim-queue-disrupt' : ''}
                `}
              >
                {/* Turn Countdown Badge */}
                <div className={`w-6 sm:w-7 h-6 sm:h-7 rounded-lg flex flex-col items-center justify-center font-black text-xs border shadow-sm ${
                  isExpedited 
                    ? 'bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 border-amber-200' 
                    : 'bg-stone-800 text-amber-200 border-amber-900/60'
                }`}>
                  <span className="leading-none text-[11px] sm:text-xs font-mono">{ticket.turnsRemaining}</span>
                  <span className="text-[6px] tracking-tighter uppercase font-black leading-none mt-0.5">
                    {ticket.turnsRemaining === 1 ? 'TURN' : 'TURNS'}
                  </span>
                </div>

                {/* Ticket Details & Barcode */}
                <div 
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isEligibleTarget && onResolvePendingDecision) {
                      onResolvePendingDecision(ticket.id);
                      return;
                    }
                    if (onInspectCard) onInspectCard(ticket.card);
                  }}
                  title={isEligibleTarget ? 'Click to target this queue ticket' : 'Click to inspect reservation item'}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-[8px] font-mono font-bold text-amber-300/80">
                      {ticket.ticketNumber}
                    </span>
                    <span className={`text-[7px] font-black px-1 rounded uppercase tracking-wider ${
                      isPlayer ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40' : 'bg-rose-500/25 text-rose-300 border border-rose-500/40'
                    }`}>
                      {isPlayer ? 'Friendly' : 'Opponent'}
                    </span>
                    {isEligibleTarget && (
                      <span className="text-[7px] font-mono font-black px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 uppercase tracking-wider shadow animate-bounce">
                        CLICK TO TARGET
                      </span>
                    )}
                  </div>
                  <div className="text-[10.5px] sm:text-xs font-bold text-slate-100 truncate max-w-[120px] sm:max-w-[170px] group-hover:text-amber-300 transition-colors">
                    {ticket.card.name}
                  </div>
                </div>

                {/* Next In Line Indicator Arrow */}
                {index === 0 && (
                  <div className="ml-1 flex items-center text-amber-400 font-bold text-[9px] animate-pulse" title="Next in line to clear triage">
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
});
