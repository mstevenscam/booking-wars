/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Streamlined Physical Booking Queue Conveyor
 */

import React from 'react';
import { Clock, Layers } from 'lucide-react';
import { QueueTicketView, PendingDecisionView } from '../types';
import { resolveCardArtwork } from '../archive/cardArtworkRegistry';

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
  isDragHoverValid?: boolean;
  isDispatching?: boolean;
}

export const QueueConveyor: React.FC<QueueConveyorProps> = React.memo(({
  queue,
  pendingDecision,
  onResolvePendingDecision,
  onInspectCard,
  canQueueSelectedCard,
  selectedCardName,
  selectedCardQueueCost,
  onQueueSelectedCard,
  onDropCardToQueue,
  disruptedTicketId = null,
  isDragHoverValid = false,
  isDispatching = false,
}) => {
  const isEmpty = queue.length === 0;

  return (
    <div
      data-testid="booking-queue-conveyor"
      data-queue-drop-zone="true"
      data-queue-count={queue.length}
      data-queue-dispatching={isDispatching ? 'true' : undefined}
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
      className={`relative w-full bg-gradient-to-r from-stone-950/90 via-amber-950/55 to-stone-950/90 border-y-2 rounded-xl px-2.5 sm:px-3.5 flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-2.5 overflow-visible shadow-xl transition-all ${
        isEmpty && !canQueueSelectedCard && !isDragHoverValid
          ? 'py-1 border-amber-800/45'
          : 'py-1 sm:py-1.5 border-amber-700/65'
      } ${
        isDragHoverValid
          ? 'border-emerald-400/90 ring-2 ring-emerald-400/75 shadow-[0_0_20px_rgba(52,211,153,0.45)]'
          : ''
      } ${
        isDispatching ? 'bw-queue-dispatch-pulse' : ''
      }`}
    >
      {/* Belt texture background */}
      <div className="absolute inset-0 conveyor-belt-strip opacity-15 pointer-events-none" />

      {/* Industrial Polished Brass Roller Pin Accents Top & Bottom */}
      <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-amber-700 via-amber-300 to-amber-700 opacity-75 pointer-events-none" />
      <div className="absolute bottom-0 inset-x-0 h-0.5 bg-gradient-to-r from-amber-700 via-amber-300 to-amber-700 opacity-75 pointer-events-none" />

      {/* Compact Queue Station Label */}
      <div className="relative z-10 flex items-center gap-1.5 sm:pr-2.5 sm:border-r border-amber-900/50 shrink-0">
        <Clock className="w-3.5 h-3.5 text-amber-300/85 shrink-0" />
        <span className="text-[9px] font-black tracking-widest text-amber-200/90 uppercase font-mono">
          QUEUE
        </span>
        {queue.length > 0 && (
          <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 border border-amber-400/40 text-[9px] font-mono font-black text-amber-200 leading-tight">
            {queue.length}
          </span>
        )}
        {canQueueSelectedCard && onQueueSelectedCard && (
          <button
            type="button"
            data-testid="queue-selected-card-button"
            onClick={(e) => {
              e.stopPropagation();
              onQueueSelectedCard();
            }}
            className="ml-1 px-2 py-0.5 rounded-full bg-amber-500/20 hover:bg-amber-500/35 active:scale-95 text-amber-200 hover:text-amber-100 font-mono font-bold text-[10px] tracking-wide border border-amber-400/60 cursor-pointer transition-all shrink-0"
            title={`Queue ${selectedCardName || 'selected card'} for 1 turn (-1 Shift discount)`}
          >
            Queue · {selectedCardQueueCost ?? 0} Shift (-1)
          </button>
        )}
      </div>

      {/* Ticket Track */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2 sm:overflow-x-auto py-0.5">
        {isEmpty ? (
          isDragHoverValid || canQueueSelectedCard ? (
            <span className="text-[10px] font-mono text-emerald-200/90 tracking-wide select-none">
              Drop here to reserve (-1 Shift)
            </span>
          ) : (
            <div className="flex items-center gap-1.5 opacity-35 select-none pointer-events-none" aria-hidden="true">
              <span className="w-6 h-1.5 rounded-full bg-amber-700/60" />
              <span className="w-6 h-1.5 rounded-full bg-amber-700/45" />
              <span className="w-6 h-1.5 rounded-full bg-amber-700/30" />
            </div>
          )
        ) : (
          queue.map((ticket) => {
            const isExpedited = ticket.priorityLevel === 'EXPEDITED' || ticket.turnsRemaining <= 1;
            const isPlayer = ticket.owner === 'PLAYER';
            const isEligibleTarget = Boolean(
              pendingDecision?.eligibleTicketIds?.includes(ticket.id)
            );
            const artUrl = resolveCardArtwork(
              ticket.card.templateId || ticket.card.id,
              ticket.card.imageUrl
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
                    return;
                  }
                  if (onInspectCard) onInspectCard(ticket.card);
                }}
                title={
                  isEligibleTarget
                    ? `Click to target ${ticket.card.name}`
                    : `${ticket.card.name} (${isPlayer ? 'Yours' : 'Opponent'} · ${ticket.turnsRemaining} ${ticket.turnsRemaining === 1 ? 'turn' : 'turns'}) — Click to inspect`
                }
                className={`relative shrink-0 flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-lg border transition-all duration-150 cursor-pointer group ${
                  isPlayer
                    ? 'bg-gradient-to-b from-stone-900 to-amber-950/85 border-amber-500/65 hover:border-amber-300 shadow-md'
                    : 'bg-gradient-to-b from-stone-900 to-rose-950/85 border-rose-500/65 hover:border-rose-300 shadow-md'
                } ${
                  isEligibleTarget
                    ? 'ring-3 ring-amber-400 border-amber-200 shadow-[0_0_20px_rgba(245,158,11,0.85)] animate-pulse'
                    : ''
                } ${
                  disruptedTicketId === ticket.id
                    ? 'ring-3 ring-rose-400 border-rose-300 anim-queue-disrupt'
                    : ''
                }`}
              >
                {/* Compact Card Thumbnail */}
                <div
                  className={`w-6 h-6 rounded overflow-hidden border shrink-0 flex items-center justify-center bg-slate-950 ${
                    isPlayer ? 'border-amber-400/60' : 'border-rose-400/60'
                  }`}
                >
                  {artUrl ? (
                    <img
                      src={artUrl}
                      alt={ticket.card.name}
                      draggable={false}
                      className="w-full h-full object-cover object-top pointer-events-none select-none"
                    />
                  ) : (
                    <Layers className="w-3.5 h-3.5 text-amber-300/70" />
                  )}
                </div>

                {/* Single-Number Turn Countdown */}
                <span
                  className={`w-5 h-5 rounded-md flex items-center justify-center font-mono font-black text-[11px] border shrink-0 ${
                    isExpedited
                      ? 'bg-amber-400 text-slate-950 border-amber-200'
                      : 'bg-stone-800 text-amber-200 border-amber-800/70'
                  }`}
                  aria-label={`${ticket.turnsRemaining} ${ticket.turnsRemaining === 1 ? 'turn' : 'turns'} remaining`}
                >
                  {ticket.turnsRemaining}
                </span>

                {/* Card Name Only */}
                <span className="text-[11px] font-bold text-slate-100 truncate max-w-[115px] sm:max-w-[155px] group-hover:text-amber-200 transition-colors">
                  {ticket.card.name}
                </span>

                {isEligibleTarget && (
                  <span className="text-[7px] font-mono font-black px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 uppercase tracking-wider shadow">
                    TARGET
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
});
