/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * In-Place Hand Card Expansion & Physical Fan-Spread Interaction
 *
 * Key architecture:
 * - Single card representation: NEVER duplicates, clones, or renders a floating preview copy.
 * - Hovering a card enlarges that exact original card element in place in the hand so its
 *   artwork, name, cost, stats, type, keywords, and full unclipped ability text are readable.
 * - Neighboring cards smoothly fan/spread sideways out of the way to create room for the
 *   enlarged card, and return smoothly to the natural fan when the pointer leaves.
 * - Clicking selects the card (never auto-deploys) and shows a compact Play / Deploy / Equip
 *   action pill attached to that same card, alongside full drag-and-drop support.
 * - Dragging immediately suppresses hover expansion so the battlefield stays completely clear.
 */

import React, { useState, useEffect, useRef } from 'react';
import { Wrench, Zap, Swords } from 'lucide-react';
import { GameViewCard } from '../types';
import { CardView } from './CardView';

interface HandFanProps {
  hand: GameViewCard[];
  shiftAvailable: number;
  selectedCardId: string | null;
  viewMode?: '3D' | '2D';
  unplayableCardIds?: Set<string>;
  glowingCardIds?: ReadonlySet<string>;
  isAimingCard?: boolean;
  aimingCardId?: string | null;
  canPlaySelectedCard?: boolean;
  onSelectCard: (cardId: string) => void;
  onPlaySelectedCard?: (card: GameViewCard) => void;
  onCancelSelection?: () => void;
  onInspectCard: (card: GameViewCard) => void;
  onDragStart?: (card: GameViewCard, e: React.DragEvent) => void;
  onPointerDownCard?: (card: GameViewCard, e: React.PointerEvent) => void;
}

const getPlayActionLabel = (card: GameViewCard): string => {
  switch (card.cardType) {
    case 'CHARACTER':
      return 'Deploy';
    case 'EQUIPMENT':
      return 'Equip';
    case 'POLICY':
    case 'INCIDENT':
    default:
      return 'Play';
  }
};

export const HandFan: React.FC<HandFanProps> = React.memo(({
  hand,
  shiftAvailable,
  selectedCardId,
  viewMode = '2D',
  unplayableCardIds,
  glowingCardIds,
  isAimingCard = false,
  aimingCardId = null,
  canPlaySelectedCard = true,
  onSelectCard,
  onPlaySelectedCard,
  onCancelSelection,
  onInspectCard,
  onDragStart,
  onPointerDownCard,
}) => {
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const didDragRef = useRef<boolean>(false);
  const suppressNextClickRef = useRef<boolean>(false);

  // Immediately clear hover enlargement whenever a drag/aim starts so dragging never flickers hover
  useEffect(() => {
    if (isAimingCard) {
      setHoveredCardId(null);
    }
  }, [isAimingCard]);

  // Clear stale hoveredCardId if that card left the hand (e.g., after play/discard)
  useEffect(() => {
    if (hoveredCardId && !hand.some((c) => c.id === hoveredCardId)) {
      setHoveredCardId(null);
    }
  }, [hand, hoveredCardId]);

  // Reset drag-click suppression reliably on global pointerup so drops never accidentally select another card
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleGlobalPointerUp = () => {
      if (didDragRef.current) {
        suppressNextClickRef.current = true;
        window.requestAnimationFrame(() => {
          suppressNextClickRef.current = false;
        });
      }
      pointerDownPosRef.current = null;
      didDragRef.current = false;
    };
    window.addEventListener('pointerup', handleGlobalPointerUp, true);
    window.addEventListener('pointercancel', handleGlobalPointerUp, true);
    return () => {
      window.removeEventListener('pointerup', handleGlobalPointerUp, true);
      window.removeEventListener('pointercancel', handleGlobalPointerUp, true);
    };
  }, []);

  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>(() => {
    if (typeof window !== 'undefined') {
      return { width: window.innerWidth, height: window.innerHeight };
    }
    return { width: 1440, height: 900 };
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      setViewportSize({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const isCompactViewport = viewportSize.height < 820;
  const isStripHandLayout = viewportSize.width < 1024;
  const isTightHeightFan = viewportSize.height < 760;

  const totalCards = hand.length;
  const maxAngle = Math.min(22, totalCards * 3.8);
  const angleStep = totalCards > 1 ? (maxAngle * 2) / (totalCards - 1) : 0;
  const cardSpacing = totalCards > 7 ? 42 : totalCards > 5 ? 50 : 58;
  // Sideways spread distance so neighboring cards fan cleanly out of the way of the enlarged card
  const spreadShift = totalCards > 7 ? 76 : totalCards > 5 ? 70 : 64;
  const is3D = viewMode === '3D';

  // Active expanded card: hovered card takes priority for inspection; otherwise selected card (hidden while dragging)
  const activeExpandedId = isAimingCard ? null : hoveredCardId ?? selectedCardId;
  const expandedIndex = activeExpandedId ? hand.findIndex((c) => c.id === activeExpandedId) : -1;

  const renderFooterPlayPill = (card: GameViewCard, canPlayNow: boolean, canAfford: boolean, hasLegalTargets: boolean) => {
    if (!onPlaySelectedCard) return null;
    const actionLabel = getPlayActionLabel(card);
    const isEquipment = card.cardType === 'EQUIPMENT';
    const isCharacter = card.cardType === 'CHARACTER';

    return (
      <button
        type="button"
        data-testid="hand-card-play-action"
        data-card-type={card.cardType}
        disabled={!canPlayNow}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onPlaySelectedCard(card);
        }}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-black text-[9.5px] uppercase tracking-wider border leading-none transition-all whitespace-nowrap ${
          canPlayNow
            ? isEquipment
              ? 'bg-sky-500/30 hover:bg-sky-500/50 active:scale-95 text-sky-100 border-sky-400/80 cursor-pointer shadow-[0_0_8px_rgba(56,189,248,0.4)]'
              : 'bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 border-amber-200 cursor-pointer shadow-[0_0_10px_rgba(245,158,11,0.5)]'
            : 'bg-slate-900/90 text-slate-400 border-slate-700 cursor-not-allowed'
        }`}
        title={
          !canAfford
            ? `Requires ${card.shiftCost} Shift`
            : !hasLegalTargets
              ? 'No legal targets currently available'
              : `${actionLabel} ${card.name} (${card.shiftCost} Shift)`
        }
      >
        {isEquipment ? (
          <Wrench className="w-2.5 h-2.5 shrink-0" />
        ) : isCharacter ? (
          <Swords className="w-2.5 h-2.5 shrink-0" />
        ) : (
          <Zap className="w-2.5 h-2.5 shrink-0" />
        )}
        <span>{actionLabel}</span>
      </button>
    );
  };

  if (isStripHandLayout) {
    return (
      <div
        data-testid="hand-fan-strip"
        className="w-full overflow-x-auto px-2 py-1.5 flex items-end justify-start sm:justify-center gap-2 select-none pointer-events-auto"
      >
        {hand.map((card, index) => {
          const isSelected = selectedCardId === card.id;
          const isHovered = !isAimingCard && hoveredCardId === card.id;
          const isExpanded = !isAimingCard && expandedIndex === index;
          const isBeingDragged = isAimingCard && aimingCardId === card.id;
          const canAfford = shiftAvailable >= card.shiftCost;
          const hasLegalTargets = !unplayableCardIds || !unplayableCardIds.has(card.id);
          const isCardPlayable = canAfford && !card.isExhausted && hasLegalTargets;
          const canPlayNow = isCardPlayable && canPlaySelectedCard;
          const isNewlyDrawn = Boolean(glowingCardIds?.has(card.id));

          return (
            <div
              key={card.id}
              data-testid={`hand-card-${card.id}`}
              data-tutorial-card-id={card.id}
              data-newly-drawn-glow={isNewlyDrawn ? 'true' : undefined}
              data-card-expanded={isExpanded ? 'true' : undefined}
              data-expanded-mode={isExpanded ? (isHovered ? 'hover' : 'selected') : undefined}
              data-card-selected={isSelected ? 'true' : undefined}
              draggable={false}
              className={`relative shrink-0 transition-all duration-150 select-none rounded-2xl ${isExpanded ? 'z-50 -translate-y-1' : 'z-10'} ${isBeingDragged ? 'opacity-35' : !hasLegalTargets ? 'opacity-65' : ''} ${isNewlyDrawn ? 'bw-phase-new-card-glow' : ''}`}
              onPointerEnter={(e) => {
                if (isAimingCard || e.pointerType === 'touch') return;
                setHoveredCardId(card.id);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'touch') return;
                setHoveredCardId((prev) => (prev === card.id ? null : prev));
              }}
              onPointerDown={(e) => {
                if (e.button !== 0 && e.pointerType === 'mouse') return;
                if ((e.target as HTMLElement | null)?.closest('button')) return;
                if (e.pointerType === 'mouse' && onPointerDownCard) {
                  e.preventDefault();
                }
                pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
                didDragRef.current = false;
                onPointerDownCard?.(card, e);
              }}
              onDragStart={(e) => {
                e.preventDefault();
              }}
              onPointerMove={(e) => {
                if (!pointerDownPosRef.current || didDragRef.current) return;
                const dx = e.clientX - pointerDownPosRef.current.x;
                const dy = e.clientY - pointerDownPosRef.current.y;
                if (dx * dx + dy * dy >= 36) didDragRef.current = true;
              }}
              onClick={() => {
                if (didDragRef.current || suppressNextClickRef.current) return;
                onSelectCard(card.id);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                onInspectCard(card);
              }}
            >
              <CardView
                card={card}
                size={isExpanded ? 'standard' : 'compact'}
                expandAbilityText={isExpanded}
                suppressHoverLift={true}
                footerCenterAction={
                  isSelected && isExpanded
                    ? renderFooterPlayPill(card, canPlayNow, canAfford, hasLegalTargets)
                    : undefined
                }
                isSelected={isSelected}
                isPlayable={isCardPlayable}
                isInteractable={true}
                onInspect={() => onInspectCard(card)}
              />
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="relative w-full h-28 sm:h-32 lg:h-36 flex items-end justify-center select-none pb-2.5 sm:pb-3 pointer-events-auto overflow-visible"
      style={is3D ? { perspective: '1200px', transformStyle: 'preserve-3d' } : undefined}
    >
      <div
        className="relative flex items-end justify-center w-full max-w-4xl h-full overflow-visible"
        style={is3D ? { transformStyle: 'preserve-3d' } : undefined}
      >
        {hand.map((card, index) => {
          const isSelected = selectedCardId === card.id;
          const isHovered = !isAimingCard && hoveredCardId === card.id;
          const isExpanded = !isAimingCard && expandedIndex === index;
          const isBeingDragged = isAimingCard && aimingCardId === card.id;
          const canAfford = shiftAvailable >= card.shiftCost;
          const hasLegalTargets = !unplayableCardIds || !unplayableCardIds.has(card.id);
          const isCardPlayable = canAfford && !card.isExhausted && hasLegalTargets;
          const canPlayNow = isCardPlayable && canPlaySelectedCard;
          const isNewlyDrawn = Boolean(glowingCardIds?.has(card.id));

          // Natural fan geometry
          const offsetIndex = index - (totalCards - 1) / 2;
          const defaultRotation = offsetIndex * (angleStep || 0);
          const defaultTranslateY = Math.pow(Math.abs(offsetIndex), 1.6) * (totalCards > 5 ? 4.5 : 3.5);
          const defaultTranslateX = offsetIndex * cardSpacing;

          // Physical fan spread: neighboring cards smoothly move sideways to make room for the enlarged original card
          let spreadOffsetPx = 0;
          let spreadRotationDelta = 0;
          if (expandedIndex >= 0 && index !== expandedIndex) {
            if (index < expandedIndex) {
              spreadOffsetPx = -spreadShift;
              spreadRotationDelta = -2.5;
            } else {
              spreadOffsetPx = spreadShift;
              spreadRotationDelta = 2.5;
            }
          }

          // Anchor enlarged card cleanly in place at the bottom of the hand (never moves out from under the pointer)
          const translateX = defaultTranslateX + spreadOffsetPx;
          const translateY = isExpanded ? -6 : defaultTranslateY;
          const rotation = isExpanded ? 0 : defaultRotation + spreadRotationDelta;
          const zIndex = isExpanded ? 70 : isSelected ? 40 : 10 + index;

          const rotateX = is3D ? (isExpanded ? 0 : 14) : 0;
          const rotateY = is3D ? (isExpanded ? 0 : offsetIndex * -1.2) : 0;
          const translateZ = is3D ? (isExpanded ? 32 : 0) : 0;

          const transformStr = is3D
            ? `translateX(${translateX}px) translateY(${translateY}px) translateZ(${translateZ}px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) rotateZ(${rotation}deg)`
            : `translateX(${translateX}px) translateY(${translateY}px) rotate(${rotation}deg)`;

          return (
            <div
              key={card.id}
              data-testid={`hand-card-${card.id}`}
              data-tutorial-card-id={card.id}
              data-newly-drawn-glow={isNewlyDrawn ? 'true' : undefined}
              data-card-expanded={isExpanded ? 'true' : undefined}
              data-expanded-mode={isExpanded ? (isHovered ? 'hover' : 'selected') : undefined}
              data-card-selected={isSelected ? 'true' : undefined}
              data-spread-offset={spreadOffsetPx}
              draggable={!onPointerDownCard}
              title={!hasLegalTargets ? `${card.name}: No legal targets currently available` : undefined}
              onPointerEnter={(e) => {
                if (isAimingCard || e.pointerType === 'touch') return;
                setHoveredCardId(card.id);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'touch') return;
                setHoveredCardId((prev) => (prev === card.id ? null : prev));
              }}
              onPointerDown={(e) => {
                if (e.button !== 0 && e.pointerType === 'mouse') return;
                if ((e.target as HTMLElement | null)?.closest('button')) return;
                if (e.pointerType === 'mouse' && onPointerDownCard) {
                  e.preventDefault();
                }
                pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
                didDragRef.current = false;
                onPointerDownCard?.(card, e);
              }}
              onPointerMove={(e) => {
                if (!pointerDownPosRef.current || didDragRef.current) return;
                const dx = e.clientX - pointerDownPosRef.current.x;
                const dy = e.clientY - pointerDownPosRef.current.y;
                if (dx * dx + dy * dy >= 36) didDragRef.current = true;
              }}
              onDragStart={(e) => {
                if (onPointerDownCard) {
                  e.preventDefault();
                  return;
                }
                if (pointerDownPosRef.current) {
                  const dx = Math.abs(e.clientX - pointerDownPosRef.current.x);
                  const dy = Math.abs(e.clientY - pointerDownPosRef.current.y);
                  if (dx < 6 && dy < 6 && (e.clientX !== 0 || e.clientY !== 0)) {
                    e.preventDefault();
                    return;
                  }
                }
                didDragRef.current = true;
                if (onDragStart) onDragStart(card, e);
              }}
              onDragEnd={() => {
                pointerDownPosRef.current = null;
                setTimeout(() => { didDragRef.current = false; }, 0);
              }}
              onClick={() => {
                if (didDragRef.current || suppressNextClickRef.current) return;
                onSelectCard(card.id);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                onInspectCard(card);
              }}
              style={{
                transform: transformStr,
                zIndex,
                transition: 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1)',
                transformOrigin: 'bottom center',
                boxShadow: isExpanded ? '0 22px 40px rgba(0,0,0,0.85)' : is3D ? '0 14px 24px rgba(0,0,0,0.65)' : undefined,
                borderRadius: '1.4rem',
                isolation: 'isolate',
              }}
              className={`absolute ${!isCompactViewport ? 'bottom-3.5' : isTightHeightFan ? 'bottom-2.5' : 'bottom-2'} cursor-grab active:cursor-grabbing origin-bottom focus-visible:outline-none ${isBeingDragged ? 'opacity-35' : !hasLegalTargets ? 'opacity-65' : ''} ${isNewlyDrawn ? 'bw-phase-new-card-glow' : ''}`}
            >
              {/* Single original CardView — enlarges directly in place with compact Deploy/Play pill in footer */}
              <CardView
                card={card}
                size={isExpanded ? 'standard' : 'compact'}
                expandAbilityText={isExpanded}
                suppressHoverLift={true}
                footerCenterAction={
                  isSelected && isExpanded
                    ? renderFooterPlayPill(card, canPlayNow, canAfford, hasLegalTargets)
                    : undefined
                }
                isSelected={isSelected}
                isPlayable={isCardPlayable}
                isInteractable={true}
                onInspect={() => onInspectCard(card)}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
});
