/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Visual Milestone 3 — Premium Hearthstone-Style Curved Hand Fan
 * 
 * Production-grade collectible card hand tray:
 * - Natural radial fan curve with smooth mathematical curvature.
 * - Overlap geometry calibrated so the 3D Shift cost crystal and title remain visible.
 * - Smooth hover elevation: Straightens, elevates above siblings, and scales without jitter.
 * - Selected state with tactile rise and glowing golden selection ring.
 * - Clear playable status (green crystal aura) when Shift points allow deployment.
 * - Full touch and keyboard accessibility (Tab, Enter, Space).
 */

import React, { useState, useEffect, useRef } from 'react';
import { GameViewCard } from '../types';
import { CardView } from './CardView';

interface HandFanProps {
  hand: GameViewCard[];
  shiftAvailable: number;
  selectedCardId: string | null;
  viewMode?: '3D' | '2D';
  unplayableCardIds?: Set<string>;
  onSelectCard: (cardId: string) => void;
  onInspectCard: (card: GameViewCard) => void;
  onDragStart?: (card: GameViewCard, e: React.DragEvent) => void;
}

export const HandFan: React.FC<HandFanProps> = React.memo(({
  hand,
  shiftAvailable,
  selectedCardId,
  viewMode = '2D',
  unplayableCardIds,
  onSelectCard,
  onInspectCard,
  onDragStart
}) => {
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const didDragRef = useRef<boolean>(false);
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
  // Calculate angular spread and horizontal spacing dynamically based on hand size
  const maxAngle = Math.min(22, totalCards * 3.8);
  const angleStep = totalCards > 1 ? (maxAngle * 2) / (totalCards - 1) : 0;

  // Horizontal card spacing (closer when more cards in hand)
  const cardSpacing = totalCards > 7 ? 32 : totalCards > 5 ? 40 : 48;

  const is3D = viewMode === '3D';

  if (isStripHandLayout) {
    return (
      <div
        data-testid="hand-fan-strip"
        className="w-full overflow-x-auto px-2 py-1 flex items-end justify-start sm:justify-center gap-2 select-none pointer-events-auto"
      >
        {hand.map((card) => {
          const isSelected = selectedCardId === card.id;
          const canAfford = shiftAvailable >= card.shiftCost;
          const hasLegalTargets = !unplayableCardIds || !unplayableCardIds.has(card.id);
          const isCardPlayable = canAfford && !card.isExhausted && hasLegalTargets;

          return (
            <div
              key={card.id}
              data-testid={`hand-card-${card.id}`}
              data-tutorial-card-id={card.id}
              className={`shrink-0 transition-transform duration-150 ${isSelected ? '-translate-y-2 z-30' : ''} ${!hasLegalTargets ? 'opacity-65' : ''}`}
              onClick={() => onSelectCard(card.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                onInspectCard(card);
              }}
            >
              <CardView
                card={card}
                size="compact"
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
      className="relative w-full h-24 sm:h-28 lg:h-32 flex items-end justify-center select-none pb-1 pointer-events-auto overflow-visible"
      style={is3D ? { perspective: '1200px', transformStyle: 'preserve-3d' } : undefined}
    >
      <div 
        className="relative flex items-end justify-center w-full max-w-4xl h-full overflow-visible"
        style={is3D ? { transformStyle: 'preserve-3d' } : undefined}
      >
        {hand.map((card, index) => {
          const isSelected = selectedCardId === card.id;
          const isHovered = hoveredCardId === card.id;
          const canAfford = shiftAvailable >= card.shiftCost;
          const hasLegalTargets = !unplayableCardIds || !unplayableCardIds.has(card.id);
          const isCardPlayable = canAfford && !card.isExhausted && hasLegalTargets;

          // Fan geometry calculation
          const offsetIndex = index - (totalCards - 1) / 2;
          const defaultRotation = offsetIndex * (angleStep || 0);
          
          // Subtle parabolic curve: cards at ends dip down slightly
          const defaultTranslateY = Math.pow(Math.abs(offsetIndex), 1.6) * (totalCards > 5 ? 4.5 : 3.5);
          const defaultTranslateX = offsetIndex * cardSpacing;

          // Dynamic transform when hovered or selected (responsive lift on compact viewports & 2D board)
          const rotation = isHovered || isSelected ? 0 : defaultRotation;
          const selectedLift = is3D && !isCompactViewport ? -76 : isTightHeightFan ? -22 : -36;
          const hoveredLift = is3D && !isCompactViewport ? -62 : isTightHeightFan ? -16 : -28;
          const translateY = isSelected 
            ? selectedLift 
            : isHovered 
              ? hoveredLift 
              : defaultTranslateY;
          const scale = isSelected 
            ? (is3D && !isCompactViewport ? 1.2 : 1.1) 
            : isHovered 
              ? (is3D && !isCompactViewport ? 1.26 : 1.14) 
              : 1;
          const zIndex = isSelected ? 40 : isHovered ? 50 : 10 + index;

          // 3D Perspective Tilt and Contact Shadow (E-2: clear Z separation prevents neighbor plane intersection)
          const rotateX = is3D ? (isHovered || isSelected ? 0 : 14) : 0;
          const rotateY = is3D ? (isHovered || isSelected ? 0 : offsetIndex * -1.2) : 0;
          const translateZ = is3D ? (isSelected ? 36 : isHovered ? 24 : 0) : 0;

          const transformStr = is3D
            ? `translateX(${defaultTranslateX}px) translateY(${translateY}px) translateZ(${translateZ}px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) rotateZ(${rotation}deg) scale(${scale})`
            : `translateX(${defaultTranslateX}px) translateY(${translateY}px) rotate(${rotation}deg) scale(${scale})`;

          return (
            <div
              key={card.id}
              data-tutorial-card-id={card.id}
              draggable
              title={!hasLegalTargets ? `${card.name}: No legal targets currently available` : undefined}
              onPointerDown={(e) => {
                pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
                didDragRef.current = false;
              }}
              onDragStart={(e) => {
                // E-3: Prevent accidental micro-movement during a single click from stealing onClick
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
              onMouseEnter={() => setHoveredCardId(card.id)}
              onMouseLeave={() => setHoveredCardId(null)}
              onClick={() => {
                if (didDragRef.current) return;
                onSelectCard(card.id);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                onInspectCard(card);
              }}
              style={{
                transform: transformStr,
                zIndex,
                transition: 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), z-index 0.08s ease',
                transformOrigin: 'bottom center',
                boxShadow: is3D ? '0 14px 24px rgba(0,0,0,0.65)' : undefined,
                borderRadius: '1.4rem',
                isolation: 'isolate',
              }}
              className={`absolute ${!isCompactViewport ? 'bottom-3' : isTightHeightFan ? 'bottom-2' : 'bottom-0'} cursor-grab active:cursor-grabbing origin-bottom focus-visible:outline-none ${!hasLegalTargets ? 'opacity-65' : ''}`}
            >
              <CardView
                card={card}
                size="compact"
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
