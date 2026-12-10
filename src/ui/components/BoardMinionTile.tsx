/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Hearthstone-Style Minion Tile on the Central Battlefield
 * 
 * Distinctive board representation: Sculpted oval frame, Attack/Stamina medallions,
 * Front Desk Guard taunt shield, active ready aura, and Option A buffer shield.
 */

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
  Swords, 
  Shield, 
  Lock, 
  Info, 
  Award,
  Sparkles,
  Zap,
  Moon
} from 'lucide-react';
import { GameViewCard, CardRarity, AbilityTriggerCueView, AbilityCueCategory } from '../types';
import { getEquipmentVisualProfile, EquipmentVisualStyle } from '../animation/combatPresentation';
import { getIconComponent, getDepartmentColor, getDepartmentDisplayName, CardView, resolveCardBodyText } from './CardView';
import { resolveCardArtwork } from '../archive/cardArtworkRegistry';
import {
  getArtworkTransformStyle,
  computeUnclippedCropStyle,
  DEFAULT_FRAME_ASPECT_RATIO,
} from '../archive/artworkPositioning';
import { isUniqueCard, isSupervisorCard, normalizeCardRarity } from '../archive/cardAccessors';
import { CardArtFallback } from './CardArtFallback';

interface BoardMinionTileProps {
  card: GameViewCard;
  isPlayerMinion?: boolean;
  isSelected?: boolean;
  canAttack?: boolean;
  isTargetable?: boolean;
  isAiming?: boolean;
  isPreparingAttack?: boolean;
  isAttackTelegraphTarget?: boolean;
  isDamaged?: boolean;
  isDefeatedExit?: boolean;
  isSummoning?: boolean;
  isQueueArrival?: boolean;
  isEquipping?: boolean;
  equipCallout?: { equipmentName: string; statText: string; style: EquipmentVisualStyle } | null;
  slotReaction?: 'BUFF' | 'HEAL' | 'SILENCE' | 'SHIELD' | 'GEAR_SHATTER' | null;
  abilityTriggerCue?: { id: string; abilityName: string; summaryText?: string; category?: AbilityCueCategory } | null;
  abilityTriggerCues?: AbilityTriggerCueView[];
  idleVariant?: number;
  onClick?: () => void;
  onInspect?: () => void;
  onPointerDownAttack?: (e: React.PointerEvent) => void;
  animationClass?: string;
  impactEffect?: 'CLASH' | 'BUFFER' | null;
}

export const BoardMinionTile: React.FC<BoardMinionTileProps> = React.memo(({
  card,
  isPlayerMinion = true,
  isSelected = false,
  canAttack = false,
  isTargetable = false,
  isAiming = false,
  isPreparingAttack = false,
  isAttackTelegraphTarget = false,
  isDamaged = false,
  isDefeatedExit = false,
  isSummoning = false,
  isQueueArrival = false,
  isEquipping = false,
  equipCallout = null,
  slotReaction = null,
  abilityTriggerCue = null,
  abilityTriggerCues,
  idleVariant = 0,
  onClick,
  onInspect,
  onPointerDownAttack,
  animationClass = '',
  impactEffect = null
}) => {
  const [showTooltip, setShowTooltip] = useState(false);
  const [tooltipCoords, setTooltipCoords] = useState<{ top: number; left: number; placeAbove: boolean } | null>(null);
  const tileRef = useRef<HTMLDivElement | null>(null);

  const updateTooltipPosition = () => {
    if (typeof window === 'undefined' || !tileRef.current) return;
    const rect = tileRef.current.getBoundingClientRect();
    const halfWidth = 112; // w-56 = 224px
    const margin = 12;
    const clampedLeft = Math.max(
      halfWidth + margin,
      Math.min(window.innerWidth - halfWidth - margin, rect.left + rect.width / 2)
    );
    const placeAbove = isPlayerMinion
      ? rect.top > 180
      : rect.bottom + 180 > window.innerHeight;
    setTooltipCoords({
      top: placeAbove ? rect.top - 12 : rect.bottom + 12,
      left: clampedLeft,
      placeAbove,
    });
  };
  const [imageError, setImageError] = useState(false);
  const [imageAspectRatio, setImageAspectRatio] = useState<number | null>(null);
  const [frameAspectRatio, setFrameAspectRatio] = useState<number>(DEFAULT_FRAME_ASPECT_RATIO);
  const [attackBoostPopup, setAttackBoostPopup] = useState<{ delta: number; seq: number } | null>(null);
  const prevAttackSnapshotRef = useRef<{ cardId: string; attack: number }>({
    cardId: card.id,
    attack: Number(card.attack ?? card.efficiency ?? 0),
  });
  const artworkFrameRef = useRef<HTMLDivElement>(null);
  const artworkImgRef = useRef<HTMLImageElement>(null);
  const IconComp = getIconComponent(card.iconName);
  const deptColor = getDepartmentColor(card.department);

  const curAttackVal = Number(card.attack ?? card.efficiency ?? 0);
  const baseAttackVal = Number(card.baseAttack ?? curAttackVal);

  useEffect(() => {
    const prev = prevAttackSnapshotRef.current;
    if (prev.cardId !== card.id) {
      prevAttackSnapshotRef.current = { cardId: card.id, attack: curAttackVal };
      setAttackBoostPopup(null);
      return;
    }
    if (curAttackVal > prev.attack) {
      const delta = curAttackVal - prev.attack;
      prevAttackSnapshotRef.current = { cardId: card.id, attack: curAttackVal };
      setAttackBoostPopup((curr) => ({ delta, seq: (curr?.seq ?? 0) + 1 }));
      const timer = setTimeout(() => {
        setAttackBoostPopup(null);
      }, 1450);
      return () => clearTimeout(timer);
    }
    if (curAttackVal !== prev.attack) {
      prevAttackSnapshotRef.current = { cardId: card.id, attack: curAttackVal };
    }
  }, [card.id, curAttackVal]);

  const resolvedArtUrl = resolveCardArtwork(card.templateId || card.id, card.imageUrl);
  const hasValidArtwork = Boolean(resolvedArtUrl && !imageError);

  useEffect(() => {
    setImageError(false);
    const img = artworkImgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setImageAspectRatio(img.naturalWidth / img.naturalHeight);
      if (artworkFrameRef.current) {
        const rect = artworkFrameRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setFrameAspectRatio(rect.width / rect.height);
        }
      }
    } else {
      setImageAspectRatio(null);
    }
  }, [resolvedArtUrl]);

  const useUnclippedCrop = Boolean(card.artworkPositioning && imageAspectRatio !== null);
  const artworkImgStyle = useUnclippedCrop
    ? computeUnclippedCropStyle(card.artworkPositioning!, imageAspectRatio!, frameAspectRatio)
    : getArtworkTransformStyle(card.artworkPositioning);

  const isSupervisor = isSupervisorCard(card);
  const isUnique = isUniqueCard(card);
  const normalizedRarity = normalizeCardRarity(card.rarity);
  const hasBuffer = (card.staminaBuffer ?? 0) > 0;
  const equipmentList = card.equipmentItems && card.equipmentItems.length > 0
    ? card.equipmentItems
    : (card.attachments || []).map((name, i) => ({
        id: `att-${i}`,
        name,
        attackBonus: 0,
        healthBonus: 0,
      }));

  // Idle breathing variation: active when not in transient action/reaction states
  const isActionState = isSelected || isPreparingAttack || isDamaged || isDefeatedExit || isSummoning || isQueueArrival || Boolean(animationClass);
  const idleClass = !isActionState ? `minion-idle-${Math.abs(idleVariant) % 5}` : '';

  // Stage 3F-C & 3F-E Dynamic Action / Reaction Class
  // Phase 1: Never apply anticipation class simultaneously with active strike animationClass
  const dynamicActionClass = isQueueArrival
    ? 'bw-queue-card-drop-in'
    : isSummoning
      ? 'anim-minion-summon-reveal'
      : isDefeatedExit
        ? 'anim-defeat-exit'
        : isDamaged
          ? 'anim-damage-recoil'
          : animationClass
            ? ''
            : isPreparingAttack
              ? (isPlayerMinion ? 'anim-attack-anticipate-player' : 'anim-attack-anticipate-opp')
              : isSelected
                ? 'anim-minion-selected'
                : '';

  const supervisorPresenceClass = isSupervisor && !isActionState ? 'anim-supervisor-presence' : '';

  const isInteractive = Boolean(onClick && !isDefeatedExit);

  return (
    <div
      ref={tileRef}
      draggable={false}
      onDragStart={(e) => e.preventDefault()}
      onMouseEnter={() => {
        updateTooltipPosition();
        setShowTooltip(true);
      }}
      onMouseLeave={() => setShowTooltip(false)}
      role={isInteractive ? 'button' : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      aria-label={isInteractive ? `${card.name} (${card.efficiency} Attack, ${card.stamina} Health)` : undefined}
      onClick={isDefeatedExit ? undefined : onClick}
      onKeyDown={isInteractive ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          onClick?.();
        }
      } : undefined}
      onPointerDown={canAttack && !isDefeatedExit ? onPointerDownAttack : undefined}
      onContextMenu={(e) => {
        e.preventDefault();
        if (onInspect && !isDefeatedExit) onInspect();
      }}
      className={`relative select-none touch-none w-16 sm:w-22 md:w-24 lg:w-28 h-24 sm:h-28 md:h-32 lg:h-36 flex flex-col items-center justify-center transition-transform duration-200 group
        ${idleClass}
        ${dynamicActionClass}
        ${supervisorPresenceClass}
        ${animationClass}
        ${isSelected && !dynamicActionClass ? 'scale-110 z-30' : ''}
        ${!isActionState ? 'hover:scale-105' : ''}
        ${isDefeatedExit ? 'pointer-events-none' : 'cursor-pointer'}
      `}
    >
      {/* Stage 3F-E Card Summoning Pedestal Energy Ripple */}
      {isSummoning && (
        <div className="absolute -inset-3 sm:-inset-4 rounded-[2.5rem] border-2 border-amber-400 anim-summon-impact-ring z-30" />
      )}

      {/* Work Package E & Phase 3: 2D Equipment Forge Attachment Pulse + Styled Callout */}
      {(isEquipping || Boolean(equipCallout)) && (() => {
        const eqStyle = equipCallout ? getEquipmentVisualProfile(equipCallout.style) : null;
        return (
          <>
            <div
              data-testid="minion-equip-pulse"
              className={`absolute -inset-2 sm:-inset-3 rounded-[2.2rem] border-2 anim-equip-attach-pulse z-30 pointer-events-none ${
                eqStyle ? eqStyle.ringClass : 'border-cyan-300'
              }`}
            />
            {equipCallout && (
              <div
                data-testid="minion-equip-callout"
                className={`absolute -top-6 left-1/2 z-45 px-2 py-0.5 rounded-full border font-mono font-black text-[8px] whitespace-nowrap shadow-xl flex items-center gap-1 anim-equip-callout ${
                  eqStyle ? eqStyle.calloutClass : 'bg-cyan-950/95 border-cyan-300 text-cyan-100'
                }`}
              >
                <Zap className="w-2.5 h-2.5 shrink-0" />
                <span>{equipCallout.equipmentName}</span>
                <span className="opacity-85">· {equipCallout.statText}</span>
              </div>
            )}
          </>
        );
      })()}

      {/* Phase 3: Target-Localized Ability / Spell Slot Reaction Ring */}
      {slotReaction && (() => {
        const reactionMap: Record<NonNullable<typeof slotReaction>, { ring: string; badge: string; label: string }> = {
          BUFF: { ring: 'border-emerald-400 shadow-[0_0_24px_rgba(52,211,153,0.85)] anim-target-buff', badge: 'bg-emerald-950/95 border-emerald-300 text-emerald-200', label: '+BOOST' },
          HEAL: { ring: 'border-teal-300 shadow-[0_0_24px_rgba(45,212,191,0.85)] anim-target-heal', badge: 'bg-teal-950/95 border-teal-300 text-teal-200', label: '+HEAL' },
          SILENCE: { ring: 'border-purple-400 shadow-[0_0_24px_rgba(168,85,247,0.9)] anim-target-silence', badge: 'bg-purple-950/95 border-purple-300 text-purple-200', label: 'SILENCED' },
          SHIELD: { ring: 'border-sky-300 shadow-[0_0_24px_rgba(56,189,248,0.9)] anim-target-shield', badge: 'bg-sky-950/95 border-sky-300 text-sky-200', label: 'SHIELDED' },
          GEAR_SHATTER: { ring: 'border-orange-400 shadow-[0_0_24px_rgba(251,146,60,0.9)] anim-target-equip-shatter', badge: 'bg-orange-950/95 border-orange-300 text-orange-200', label: 'GEAR LOST' },
        };
        const cfg = reactionMap[slotReaction];
        return (
          <div
            data-testid="minion-slot-reaction"
            data-reaction-type={slotReaction}
            className={`absolute -inset-2 sm:-inset-3 rounded-[2.2rem] border-2 z-35 pointer-events-none ${cfg.ring}`}
          >
            <div className={`absolute -bottom-3 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full border font-mono font-black text-[7.5px] tracking-wider uppercase whitespace-nowrap shadow ${cfg.badge}`}>
              {cfg.label}
            </div>
          </div>
        );
      })()}

      {/* Phase 1: Incoming Attack Telegraph Target Reticle */}
      {isAttackTelegraphTarget && (
        <div
          data-testid="attack-telegraph-target-ring"
          className="absolute -inset-2.5 sm:-inset-3 rounded-[2.3rem] border-3 border-rose-400 shadow-[0_0_24px_rgba(244,63,94,0.9)] anim-telegraph-target z-35 pointer-events-none"
        >
          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-rose-600 text-white border border-rose-200 font-mono font-black text-[8px] tracking-wider uppercase whitespace-nowrap shadow-lg">
            INCOMING
          </div>
        </div>
      )}

      {/* Workstream G & Phase 3: Stacked Non-blocking Ability Trigger Sigil Cues */}
      {(() => {
        const cuesToRender =
          abilityTriggerCues && abilityTriggerCues.length > 0
            ? abilityTriggerCues.slice(-3)
            : abilityTriggerCue
              ? [abilityTriggerCue]
              : [];
        if (cuesToRender.length === 0) return null;

        const categoryClassMap: Record<AbilityCueCategory, string> = {
          DAMAGE: 'bg-rose-950/95 border-rose-400/90 text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.75)]',
          HEAL: 'bg-teal-950/95 border-teal-300/90 text-teal-100 shadow-[0_0_16px_rgba(45,212,191,0.75)]',
          BUFF: 'bg-emerald-950/95 border-emerald-300/90 text-emerald-100 shadow-[0_0_16px_rgba(52,211,153,0.75)]',
          DEBUFF: 'bg-purple-950/95 border-purple-400/90 text-purple-100 shadow-[0_0_16px_rgba(168,85,247,0.75)]',
          DRAW: 'bg-sky-950/95 border-sky-300/90 text-sky-100 shadow-[0_0_16px_rgba(56,189,248,0.75)]',
          SHIELD: 'bg-cyan-950/95 border-cyan-300/90 text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.75)]',
          QUEUE: 'bg-amber-950/95 border-amber-400/90 text-amber-100 shadow-[0_0_16px_rgba(245,158,11,0.75)]',
          RESOURCE: 'bg-cyan-950/95 border-cyan-300/90 text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.75)]',
          GENERAL: 'bg-amber-950/95 border-amber-300/90 text-amber-200 shadow-[0_0_16px_rgba(245,158,11,0.75)]',
        };

        return cuesToRender.map((cue, idx) => {
          const catClass = categoryClassMap[cue.category || 'GENERAL'];
          return (
            <div
              key={cue.id}
              data-testid="ability-trigger-cue"
              data-ability-category={cue.category || 'GENERAL'}
              style={{ top: `${-16 - idx * 20}px` }}
              className={`absolute left-1/2 z-40 px-2 py-0.5 rounded-full border font-mono font-bold text-[8.5px] whitespace-nowrap flex items-center gap-1 pointer-events-none anim-ability-trigger-cue ${catClass}`}
            >
              <Sparkles className="w-2.5 h-2.5 shrink-0" />
              <span>{cue.abilityName}</span>
              {cue.summaryText && (
                <span className="font-black opacity-90">· {cue.summaryText}</span>
              )}
            </div>
          );
        });
      })()}

      {/* Stage 3F-E Defeat Disintegration Archive Embers */}
      {isDefeatedExit && (
        <div className="absolute inset-0 flex items-center justify-center z-40 pointer-events-none anim-defeat-ember">
          <div className="w-8 h-8 rounded-full bg-amber-600/70 blur-sm shadow-[0_0_15px_rgba(245,158,11,0.8)]" />
        </div>
      )}
      {/* Front Desk Guard Heavy Wooden/Metal Taunt Shield Rim */}
      {card.isGuard && (
        <div className="absolute -inset-2.5 rounded-3xl border-3 border-amber-600/90 bg-gradient-to-b from-amber-900/40 via-stone-900/50 to-amber-950/70 guard-shield-glow -z-10 shadow-2xl">
          <div className={`absolute -top-3 ${hasBuffer ? 'left-1' : 'left-1/2 transform -translate-x-1/2'} px-2 py-0.5 rounded-full bg-blue-900 border border-blue-400 text-blue-200 text-[8px] font-black uppercase tracking-wider flex items-center gap-0.5 shadow z-20`}>
            <Shield className="w-2.5 h-2.5 fill-blue-400" />
            GUARD
          </div>
        </div>
      )}

      {/* Queue Dispatch Beam & Brass Impact Ring when arriving from Booking Queue */}
      {isQueueArrival && !isDefeatedExit && (
        <>
          <div
            aria-hidden="true"
            data-queue-arrival="true"
            className="bw-queue-beam-flash absolute -inset-x-2 -top-8 bottom-0 rounded-2xl bg-gradient-to-b from-amber-300/60 via-amber-400/25 to-transparent pointer-events-none z-40"
          />
          <div
            aria-hidden="true"
            className="bw-queue-beam-flash absolute -inset-2 rounded-[2.2rem] border-3 border-amber-300 shadow-[0_0_26px_rgba(251,191,36,0.9)] pointer-events-none z-40"
          />
        </>
      )}

      {/* Vivid Outer Green Aura when Ready to Attack */}
      {canAttack && !isSelected && !isDefeatedExit && (
        <div
          aria-hidden="true"
          data-ready-attack-aura="true"
          className="absolute -inset-2 rounded-[2.2rem] bg-emerald-400/30 blur-md pointer-events-none -z-10"
        />
      )}

      {/* Oval Minion Frame */}
      <div className={`relative w-full h-[88%] rounded-[2rem] border-3 overflow-hidden shadow-2xl flex flex-col justify-between transition-all
        ${isSupervisor 
          ? 'card-rarity-supervisor bg-gradient-to-b from-amber-950/80 via-slate-900 to-slate-950' 
          : normalizedRarity === 'RARE'
            ? 'card-rarity-rare bg-gradient-to-b from-sky-950/60 via-slate-900 to-slate-950'
            : normalizedRarity === 'UNCOMMON'
              ? 'card-rarity-uncommon bg-gradient-to-b from-emerald-950/60 via-slate-900 to-slate-950'
              : 'card-rarity-common bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950'
        }
        ${canAttack && !isSelected ? 'minion-ready-glow border-emerald-300 ring-3 ring-green-400' : ''}
        ${isSelected ? 'ring-3 ring-amber-400 shadow-[0_0_25px_rgba(245,158,11,0.8)] border-amber-300' : ''}
        ${isTargetable ? 'ring-3 ring-red-500 shadow-[0_0_25px_rgba(239,68,68,0.8)] anim-target-valid' : ''}
        ${card.isExhausted ? 'opacity-70 saturate-60' : ''}
      `}>
        {/* Subtle holographic foil shimmer for Supervisor and Unique board minions */}
        {(isSupervisor || isUnique) && (
          <div className="absolute inset-0 card-holo-shimmer z-10 pointer-events-none rounded-[1.8rem]" />
        )}

        {/* Minion Artwork Portrait */}
        <div
          ref={artworkFrameRef}
          className="relative w-full h-[62%] bg-slate-950 flex items-center justify-center overflow-hidden border-b-2 border-slate-700/80"
        >
          {hasValidArtwork ? (
            <img 
              ref={artworkImgRef}
              src={resolvedArtUrl!} 
              alt={card.name} 
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                  setImageAspectRatio(img.naturalWidth / img.naturalHeight);
                }
                if (artworkFrameRef.current) {
                  const rect = artworkFrameRef.current.getBoundingClientRect();
                  if (rect.width > 0 && rect.height > 0) {
                    setFrameAspectRatio(rect.width / rect.height);
                  }
                }
              }}
              onError={() => setImageError(true)}
              className={
                useUnclippedCrop
                  ? 'absolute max-w-none max-h-none pointer-events-none select-none filter contrast-105'
                  : 'w-full h-full object-cover pointer-events-none select-none filter contrast-105'
              }
              style={artworkImgStyle}
              draggable={false} 
              referrerPolicy="no-referrer" 
            />
          ) : (
            <CardArtFallback
              cardType={card.cardType}
              department={card.department}
              rarity={card.rarity}
              cardName={card.name}
              iconName={card.iconName}
              size="board"
            />
          )}
          
          {/* Option A Stamina Buffer Ring Halo */}
          {hasBuffer && (
            <div className="absolute inset-0 border-2 border-cyan-400/80 animate-pulse pointer-events-none rounded-[1.8rem]" />
          )}

          {/* Resting Sleep Badge */}
          {card.isExhausted && (
            <div className={`absolute top-1 ${equipmentList.length > 0 ? 'right-7' : 'right-1'} flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-slate-950/90 border border-slate-700 text-amber-300 text-[8px] font-black pointer-events-none`}>
              <Moon className="w-2.5 h-2.5 text-amber-400" />
              <span>ZZZ</span>
            </div>
          )}

          {/* Attached Equipment Gear Badge */}
          {((card.attachments && card.attachments.length > 0) || equipmentList.length > 0) && (
            <div
              className={`absolute top-1 right-1 z-20 px-1.5 py-0.5 rounded-full text-[8px] font-black flex items-center gap-0.5 shadow-md pointer-events-none border ${
                card.isSilenced
                  ? 'bg-slate-900/95 border-slate-500 text-slate-400 opacity-75 line-through'
                  : 'bg-amber-950/95 border-amber-400 text-amber-300'
              }`}
              title={`Equipped Gear (${equipmentList.length})${card.isSilenced ? ' [SUPPRESSED]' : ''}: ${equipmentList.map((eq) => `${eq.name}${(eq.attackBonus || eq.healthBonus) ? ` (+${eq.attackBonus ?? 0}/+${eq.healthBonus ?? 0})` : ''}`).join(', ')}`}
            >
              <Zap className={`w-2.5 h-2.5 ${card.isSilenced ? 'text-slate-400' : 'fill-amber-400 text-amber-300'}`} />
              <span>{card.attachments && card.attachments.length > 0 ? <>x{card.attachments.length}</> : <>x{equipmentList.length}</>}</span>
            </div>
          )}

          {/* Silenced Status Indicator */}
          {card.isSilenced && (
            <div className="absolute bottom-1 left-1/2 -translate-x-1/2 z-20 px-1.5 py-0.5 rounded bg-slate-950/95 border border-slate-500 text-slate-300 text-[7px] font-mono font-black tracking-wider uppercase pointer-events-none shadow">
              SILENCED
            </div>
          )}

          {/* Divine Lanyard First-Damage Shield */}
          {card.hasFirstDamageShield && (
            <div
              data-testid="minion-lanyard-shield"
              className="absolute top-1.5 left-1/2 -translate-x-1/2 z-20 px-1.5 py-0.5 rounded-full bg-amber-950/95 border border-amber-300/80 text-amber-200 text-[7px] font-black tracking-wider uppercase pointer-events-none shadow-[0_0_8px_rgba(251,191,36,0.45)] flex items-center gap-0.5 whitespace-nowrap"
              title="First-damage shield active (blocks next incoming damage)"
            >
              <Shield className="w-2.5 h-2.5 text-amber-300" />
              <span>SHIELDED</span>
            </div>
          )}
        </div>

        {/* Minion Name Ribbon with safe padding from corner stat medallions */}
        <div className="px-3.5 sm:px-4 py-0.5 bg-slate-950/95 text-center border-t border-white/10">
          <div className="font-black text-slate-100 text-[9px] sm:text-[10px] truncate leading-tight tracking-tight" title={card.name}>
            {card.name}
          </div>
          <div className="text-[7px] text-amber-400 font-bold uppercase tracking-wider">
            {getDepartmentDisplayName(card.department)}
          </div>
        </div>

        {/* Touch-Friendly (i) Info Button */}
        {onInspect && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onInspect();
            }}
            className="absolute top-1 left-1 z-20 w-5 h-5 rounded-full bg-slate-950/80 hover:bg-amber-500 text-slate-300 hover:text-slate-950 border border-white/20 flex items-center justify-center transition-colors shadow-sm"
            title="Inspect full lore and ability"
          >
            <Info className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* STAT MEDALLIONS (Hearthstone-style bottom corner jewels) */}

      {/* Attack (Efficiency) Medallion — Bottom Left Sword (Green when boosted above base Attack) */}
      {(() => {
        const isAttackBuffed = curAttackVal > baseAttackVal;
        const isAttackDebuffed = curAttackVal < baseAttackVal;
        const attackState = isAttackBuffed ? 'buffed' : isAttackDebuffed ? 'debuffed' : 'base';
        const isPopping = Boolean(attackBoostPopup) || (slotReaction === 'BUFF' && isAttackBuffed);
        const attackMedallionStyle = isAttackBuffed
          ? 'bg-gradient-to-br from-emerald-300 via-green-500 to-emerald-700 border-emerald-100 ring-2 ring-emerald-300/90 shadow-[0_0_16px_rgba(52,211,153,0.9)]'
          : isAttackDebuffed
            ? 'bg-gradient-to-br from-slate-500 via-rose-800 to-slate-900 border-rose-300/80'
            : 'bg-gradient-to-br from-yellow-500 via-amber-600 to-red-700 border-amber-200';
        const attackTitle = isAttackBuffed
          ? `Attack: ${curAttackVal} (Base ${baseAttackVal}, +${curAttackVal - baseAttackVal})`
          : isAttackDebuffed
            ? `Attack: ${curAttackVal} (Base ${baseAttackVal})`
            : `Attack: ${curAttackVal}`;
        return (
          <div
            key={attackBoostPopup ? `atk-pop-${attackBoostPopup.seq}` : 'atk-base'}
            data-testid="minion-attack-medallion"
            data-attack-state={attackState}
            className={`absolute -bottom-1 -left-1 z-20 w-6 sm:w-7 md:w-8 h-6 sm:h-7 md:h-8 rounded-full border-2 shadow-xl flex items-center justify-center text-white font-black text-[11px] sm:text-xs md:text-sm font-mono tabular-nums drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)] transition-colors ${attackMedallionStyle} ${isPopping ? 'bw-attack-buff-pop' : ''}`}
            title={attackTitle}
          >
            {attackBoostPopup && (
              <span
                data-testid="minion-attack-boost-popup"
                className="bw-stat-delta-float absolute -top-6 left-1/2 z-40 px-1.5 py-0.5 rounded-full bg-emerald-950/95 border border-emerald-300 text-emerald-200 text-[10px] font-black tracking-tight shadow-lg whitespace-nowrap pointer-events-none"
              >
                +{attackBoostPopup.delta} ATK
              </span>
            )}
            <span className="leading-none drop-shadow">{curAttackVal}</span>
          </div>
        );
      })()}

      {/* Stamina (Health) Medallion — Bottom Right Shield (Green full, Crimson wounded, Cyan shielded buffer) */}
      {(() => {
        const curHp = Number(card.health ?? card.stamina ?? 0);
        const maxHp = Number(card.maxHealth ?? card.maxStamina ?? curHp);
        const isWounded = curHp < maxHp;
        const medallionState = hasBuffer ? 'buffer' : isWounded ? 'damaged' : 'full';
        const medallionStyle = hasBuffer
          ? 'bg-gradient-to-br from-cyan-400 via-blue-600 to-cyan-800 border-cyan-200 ring-2 ring-cyan-400/80 animate-pulse'
          : isWounded
            ? 'bg-gradient-to-br from-rose-500 via-red-600 to-rose-900 border-rose-200 ring-1 ring-rose-400/60'
            : 'bg-gradient-to-br from-emerald-400 via-green-600 to-teal-800 border-emerald-200';
        return (
          <div
            data-testid="minion-health-medallion"
            data-health-state={medallionState}
            className={`absolute -bottom-1 -right-1 z-20 w-6 sm:w-7 md:w-8 h-6 sm:h-7 md:h-8 rounded-full border-2 shadow-xl flex items-center justify-center text-white font-black text-[11px] sm:text-xs md:text-sm font-mono tabular-nums drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)] ${medallionStyle}`}
            title={`Health: ${curHp} / ${maxHp}${hasBuffer ? ` (+${card.healthBuffer ?? card.staminaBuffer} Buffer)` : ''}`}
          >
            <span className="leading-none drop-shadow">{curHp}</span>
          </div>
        );
      })()}

      {/* Option A Ablative Buffer Tag */}
      {hasBuffer && (
        <div className={`absolute -top-3 ${card.isGuard ? 'right-1' : 'left-1/2 transform -translate-x-1/2'} z-20 px-1.5 py-0.5 rounded-full bg-cyan-950 border border-cyan-400 text-cyan-300 text-[8px] font-black shadow-md flex items-center gap-0.5 whitespace-nowrap`}>
          <span>+{card.healthBuffer ?? card.staminaBuffer} BUF</span>
        </div>
      )}

      {/* Stage 3F-D Collision Burst Overlays */}
      {impactEffect === 'CLASH' && (
        <div className="absolute inset-0 flex items-center justify-center z-40 pointer-events-none anim-clash-burst">
          <div className="w-16 h-16 rounded-full bg-gradient-to-r from-amber-400 via-yellow-200 to-red-500 flex items-center justify-center shadow-[0_0_30px_rgba(245,158,11,1)]">
            <Sparkles className="w-10 h-10 text-white fill-amber-100" />
          </div>
        </div>
      )}
      {impactEffect === 'BUFFER' && (
        <div className="absolute inset-0 flex items-center justify-center z-40 pointer-events-none anim-buffer-deflect">
          <div className="w-16 h-16 rounded-full bg-gradient-to-r from-cyan-400 via-sky-200 to-blue-500 flex items-center justify-center shadow-[0_0_30px_rgba(56,189,248,1)] border-2 border-cyan-100">
            <Shield className="w-10 h-10 text-white fill-cyan-200" />
          </div>
        </div>
      )}

      {/* Target Reticle Overlay */}
      {isTargetable && (
        <div className="absolute inset-0 bg-red-600/25 rounded-[2rem] flex items-center justify-center z-30 pointer-events-none">
          <div className="px-2 py-0.5 bg-red-600 text-white font-black text-[9px] rounded-full shadow-lg border border-red-300 animate-bounce flex items-center gap-0.5">
            <Swords className="w-2.5 h-2.5" />
            TARGET
          </div>
        </div>
      )}

      {/* Tactical Card Tooltip on Hover (hidden while aiming/selecting/targeting so opposite-lane cards stay unobscured) */}
      {showTooltip && !isAiming && !isSelected && !isTargetable && (() => {
        const tooltipNode = (
          <div
            data-testid="board-minion-hover-tooltip"
            style={
              tooltipCoords
                ? {
                    position: 'fixed',
                    top: tooltipCoords.top,
                    left: tooltipCoords.left,
                    transform: tooltipCoords.placeAbove
                      ? 'translate(-50%, -100%)'
                      : 'translate(-50%, 0)',
                  }
                : undefined
            }
            className={`${
              tooltipCoords
                ? 'fixed z-[9999]'
                : `absolute ${isPlayerMinion ? 'bottom-full mb-3' : 'top-full mt-3'} left-1/2 transform -translate-x-1/2 z-[9999]`
            } w-56 p-2.5 rounded-2xl bg-slate-900/98 border border-amber-500/50 shadow-2xl text-left pointer-events-none animate-in fade-in zoom-in-95 duration-150 backdrop-blur-md`}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-1">
              <span className="font-bold text-slate-100 text-xs truncate">{card.name}</span>
              <span className="text-[10px] font-mono text-amber-400 font-bold">{card.shiftCost} SHIFT</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[9.5px] font-mono text-slate-300">
              <span>Attack {card.attack ?? card.efficiency}</span>
              <span>Health {card.health ?? card.stamina}/{card.maxHealth ?? card.maxStamina}</span>
            </div>
            {card.abilityName && (
              <div className="mt-1 text-[10.5px] text-amber-300 font-bold">
                {card.abilityName}:
              </div>
            )}
            {(() => {
              const body = resolveCardBodyText(card);
              if (!body) return null;
              return (
                <div
                  data-tooltip-text-kind={body.isLore ? 'lore' : 'ability'}
                  className={`text-[10px] leading-snug mt-0.5 ${body.isLore ? 'italic text-slate-400' : 'text-slate-300'}`}
                >
                  {body.text}
                </div>
              );
            })()}
            {equipmentList.length > 0 && (
              <div className={`mt-1.5 pt-1 border-t border-slate-800 ${card.isSilenced ? 'opacity-60' : ''}`}>
                <div className="flex items-center justify-between text-[8.5px] font-mono font-bold uppercase text-amber-400">
                  <span>Attached Equipment ({equipmentList.length})</span>
                  {card.isSilenced && (
                    <span className="text-slate-400 bg-slate-800 px-1 rounded">SUPPRESSED</span>
                  )}
                </div>
                <div className="mt-0.5 space-y-0.5">
                  {equipmentList.map((eq, idx) => (
                    <div key={eq.id || idx} className={`text-[9.5px] flex items-center justify-between ${card.isSilenced ? 'line-through text-slate-400' : 'text-amber-200'}`}>
                      <span className="truncate">{eq.name}</span>
                      <span className="font-mono text-[8.5px] text-amber-300 shrink-0 ml-1">
                        +{eq.attackBonus ?? 0} ATK / +{eq.healthBonus ?? 0} HP
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {card.keywords.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {card.keywords.map((kw, i) => (
                  <span key={i} className="text-[8px] px-1 py-0.5 rounded bg-slate-800 text-amber-200 border border-slate-700 font-medium">
                    {kw}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
        return typeof document !== 'undefined'
          ? createPortal(tooltipNode, document.body)
          : tooltipNode;
      })()}
    </div>
  );
});
