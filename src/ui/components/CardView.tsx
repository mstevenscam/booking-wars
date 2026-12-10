/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Master Visual Overhaul (Stage V1) — Hearthstone-Tier Digital Collectible Card Component
 * 
 * Production-grade CCG card architecture:
 * - 3D physical card chassis with tactile bevels, metallic trims, and cast shadows.
 * - 4 distinct category-sculpted frames: Work Study (Character), Equipment, Webco (Incident), Policy.
 * - Ornate Supervisor 24k gold dragon filigree with towering crowning crest.
 * - 3D faceted Shift Length crystal (Hearthstone-style mana gem with specular highlights).
 * - Attack (Efficiency) spiked star medallion & Stamina (Health) sculpted ruby shield.
 * - Rarity diamond jewel embedded into the central crossbar ribbon.
 * - High-resolution original illustrated artwork with fallback to procedural studio art engine.
 * - Unclipped rules text box, satirical lore, and metallic keyword badges.
 * - Interactive states: Playable emerald aura, selected amber glow, tactile hover elevation,
 *   resting exhaustion wash, and Front Desk Guard heavy taunt rim.
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Shield, 
  Wrench, 
  Camera, 
  Mic, 
  Flame, 
  ScrollText, 
  Hammer, 
  FileCheck, 
  Clipboard, 
  Glasses, 
  Archive, 
  Cpu, 
  Coffee, 
  Boxes,
  Lock,
  Sparkles,
  Info,
  Crown,
  AlertTriangle,
  Paperclip,
  Zap,
  UserCheck,
  Key,
  CalendarX,
  Cable,
  Radio
} from 'lucide-react';
import { GameViewCard, CardRarity, CardType, Department } from '../types';
import { resolveCardArtwork } from '../archive/cardArtworkRegistry';
import { SECRET_CARD_ID } from '../secretCards';
import {
  getArtworkTransformStyle,
  computeUnclippedCropStyle,
  DEFAULT_FRAME_ASPECT_RATIO,
} from '../archive/artworkPositioning';
import {
  isUniqueCard,
  getRarityDisplayName,
  isSupervisorCard,
  normalizeCardRarity,
  isWorkStudyClassification,
} from '../archive/cardAccessors';
import { CardArtFallback } from './CardArtFallback';
import { CardFrameHardware } from './CardFrameOverlay';

interface CardViewProps {
  card: GameViewCard;
  size?: 'compact' | 'standard' | 'large' | 'board';
  isSelected?: boolean;
  isInteractable?: boolean;
  canAttack?: boolean;
  isPlayable?: boolean;
  expandAbilityText?: boolean;
  suppressHoverLift?: boolean;
  footerCenterAction?: React.ReactNode;
  onClick?: () => void;
  onInspect?: () => void;
  customOverlay?: React.ReactNode;
  animationClass?: string;
}

export const getIconComponent = (iconName: string) => {
  switch (iconName) {
    case 'Wrench': return Wrench;
    case 'Camera': return Camera;
    case 'Mic': return Mic;
    case 'Flame': return Flame;
    case 'ScrollText': return ScrollText;
    case 'Hammer': return Hammer;
    case 'FileCheck': return FileCheck;
    case 'Clipboard': return Clipboard;
    case 'Glasses': return Glasses;
    case 'Archive': return Archive;
    case 'Cpu': return Cpu;
    case 'Coffee': return Coffee;
    case 'Boxes': return Boxes;
    case 'Shield': return Shield;
    case 'UserCheck': return UserCheck;
    case 'Key': return Key;
    case 'CalendarX': return CalendarX;
    case 'Cable': return Cable;
    case 'Radio': return Radio;
    case 'AlertTriangle': return AlertTriangle;
    default: return Sparkles;
  }
};

export const getDepartmentColor = (dept: Department) => {
  switch (dept) {
    case 'TECH': return 'text-amber-400 border-amber-500/40 bg-amber-500/10';
    case 'ADMIN': return 'text-rose-400 border-rose-500/40 bg-rose-500/10';
    case 'FACILITIES': return 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10';
    case 'BOOKING': return 'text-cyan-400 border-cyan-500/40 bg-cyan-500/10';
    case 'CHAOS': return 'text-purple-400 border-purple-500/40 bg-purple-500/10';
    default: return 'text-slate-400 border-slate-500/40 bg-slate-500/10';
  }
};

export const resolveCardBodyText = (
  card: Pick<GameViewCard, 'abilityDesc' | 'flavor'>
): { text: string; isLore: boolean } | null => {
  const abilityDesc = card.abilityDesc?.trim();
  if (abilityDesc) {
    return { text: abilityDesc, isLore: false };
  }
  const flavor = card.flavor?.trim();
  if (flavor) {
    return { text: flavor, isLore: true };
  }
  return null;
};

export const getDepartmentTooltip = (dept: Department): string => {
  switch (dept) {
    case 'CHAOS': return '1/1 is the Chaos department.';
    case 'TECH': return 'Tech & Film department.';
    case 'BOOKING': return 'Booking department.';
    case 'FACILITIES': return 'Media department.';
    case 'ADMIN': return 'Supervisor department.';
    default: return `${dept} department.`;
  }
};

export const getDepartmentDisplayName = (dept: Department) => {
  switch (dept) {
    case 'TECH': return 'Student';
    case 'ADMIN': return 'Tech';
    case 'FACILITIES': return 'Anti Workstudy';
    case 'BOOKING': return 'CHAOS';
    case 'CHAOS': return '1/1';
    default: return dept;
  }
};

export const getCardTypeDisplayName = (
  cardType: CardType,
  includeSpellHint = false,
  cardMeta?: { isSupervisor?: boolean | null; isWorkStudy?: boolean | null; subtype?: string | null; rarity?: string | null }
): string => {
  switch (cardType) {
    case 'CHARACTER': {
      if (cardMeta) {
        if (isSupervisorCard(cardMeta)) return 'Supervisor';
        if (typeof cardMeta.subtype === 'string' && cardMeta.subtype.trim().toUpperCase() === 'FACULTY') return 'Faculty';
        if (isWorkStudyClassification({ cardType, ...cardMeta })) return 'Work Study';
      }
      return 'Work Study';
    }
    case 'INCIDENT': return includeSpellHint ? 'Webco (spell)' : 'Webco';
    case 'EQUIPMENT': return 'Equipment';
    case 'POLICY': return 'Policy';
    default: return cardType;
  }
};

export const CardView: React.FC<CardViewProps> = ({
  card,
  size = 'standard',
  isSelected = false,
  isInteractable = true,
  canAttack = false,
  isPlayable = false,
  expandAbilityText = false,
  suppressHoverLift = false,
  footerCenterAction,
  onClick,
  onInspect,
  customOverlay,
  animationClass = ''
}) => {
  const [imageError, setImageError] = useState(false);
  const [imageAspectRatio, setImageAspectRatio] = useState<number | null>(null);
  const [frameAspectRatio, setFrameAspectRatio] = useState<number>(DEFAULT_FRAME_ASPECT_RATIO);
  const artworkWindowRef = useRef<HTMLDivElement>(null);
  const artworkImgRef = useRef<HTMLImageElement>(null);
  const IconComp = getIconComponent(card.iconName);

  const isSupervisor = isSupervisorCard(card);
  const isUnique = isUniqueCard(card);
  const normalizedRarity = normalizeCardRarity(card.rarity);
  const isCharacter = card.cardType === 'CHARACTER';
  const isIncident = card.cardType === 'INCIDENT';
  const isEquipment = card.cardType === 'EQUIPMENT';
  const isPolicy = card.cardType === 'POLICY';
  const hasBuffer = (card.staminaBuffer ?? 0) > 0;

  // Resolve artwork: check explicit imageUrl, registry, or fallback
  const resolvedArtUrl = resolveCardArtwork(card.templateId || card.id, card.imageUrl);
  useEffect(() => {
    setImageError(false);
    const img = artworkImgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setImageAspectRatio(img.naturalWidth / img.naturalHeight);
      if (artworkWindowRef.current) {
        const rect = artworkWindowRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setFrameAspectRatio(rect.width / rect.height);
        }
      }
    } else {
      setImageAspectRatio(null);
    }
  }, [resolvedArtUrl]);
  const hasValidArtwork = Boolean(resolvedArtUrl && !imageError);
  const useUnclippedCrop = Boolean(card.artworkPositioning && imageAspectRatio !== null);
  const artworkImgStyle = useUnclippedCrop
    ? computeUnclippedCropStyle(card.artworkPositioning!, imageAspectRatio!, frameAspectRatio)
    : getArtworkTransformStyle(card.artworkPositioning);

  // Category frame styling (both new CCG classes and established classes for regression safety)
  const typeFrameClass = isIncident
    ? 'ccg-frame-incident card-frame-incident bg-caution-hatch'
    : isEquipment
      ? 'ccg-frame-equipment card-frame-equipment bg-blueprint-grid'
      : isPolicy
        ? 'ccg-frame-policy card-frame-policy bg-institutional-parchment'
        : 'ccg-frame-character card-frame-character';

  // Rarity styling (independent of Supervisor classification and UNIQUE designation)
  const supervisorClass = isSupervisor ? 'ccg-frame-supervisor card-rarity-supervisor' : '';
  const rarityBezelClass = normalizedRarity === 'RARE'
    ? 'card-rarity-rare'
    : normalizedRarity === 'UNCOMMON'
      ? 'card-rarity-uncommon'
      : 'card-rarity-common';

  const gemClass = normalizedRarity === 'RARE'
    ? 'rarity-gem-rare'
    : normalizedRarity === 'UNCOMMON'
      ? 'rarity-gem-uncommon'
      : normalizedRarity === 'UNASSIGNED'
        ? 'rarity-gem-common opacity-60'
        : 'rarity-gem-common';

  const rarityDiamondClass = normalizedRarity === 'RARE'
    ? 'ccg-rarity-rare'
    : normalizedRarity === 'UNCOMMON'
      ? 'ccg-rarity-uncommon'
      : normalizedRarity === 'UNASSIGNED'
        ? 'ccg-rarity-common opacity-60'
        : 'ccg-rarity-common';

  // Dimensional sizes
  const dimensions = expandAbilityText
    ? 'w-48 sm:w-52 min-h-[256px] sm:min-h-[284px] h-auto text-xs'
    : {
        compact: 'w-28 sm:w-32 h-40 sm:h-46 text-[9.5px]',
        board: 'w-full max-w-[130px] sm:max-w-[155px] h-46 sm:h-58 text-[10px] sm:text-xs',
        standard: 'w-42 sm:w-48 h-60 sm:h-68 text-xs',
        large: 'w-68 sm:w-76 h-96 sm:h-[430px] text-sm'
      }[size];

  const isCompact = size === 'compact';
  const isLarge = size === 'large';

  return (
    <div
      tabIndex={isInteractable ? 0 : -1}
      onClick={isInteractable ? onClick : undefined}
      onKeyDown={(e) => {
        if (!isInteractable) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (onClick) onClick();
        } else if (e.key === 'i' || e.key === 'I') {
          e.preventDefault();
          if (onInspect) onInspect();
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        if (onInspect) onInspect();
      }}
      className={`ccg-card-chassis card-tactile-depth select-none flex flex-col justify-between group outline-none
        ${dimensions}
        ${typeFrameClass}
        ${rarityBezelClass}
        ${supervisorClass}
        ${card.isGuard ? 'guard-shield-glow ring-2 ring-blue-500/90' : ''}
        ${isSelected ? 'ring-3 ring-amber-400 scale-[1.06] -translate-y-2 card-glow-amber z-40' : ''}
        ${canAttack && !isSelected ? 'ring-2 ring-emerald-400 minion-ready-glow cursor-pointer' : ''}
        ${isPlayable && !isSelected ? 'card-playable-glow ring-2 ring-emerald-400/90' : ''}
        ${isInteractable ? (suppressHoverLift ? 'cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-400' : 'hover:-translate-y-2 hover:scale-[1.03] cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-400') : 'cursor-default'}
        ${card.isExhausted ? 'opacity-70 saturate-60' : 'opacity-100'}
        ${animationClass}
      `}
    >
      {/* Layered Industrial Fantasy Hardware (Corner Bolsters, Trim Channel, Supervisor Crown, UNIQUE Seal) */}
      <CardFrameHardware
        cardType={card.cardType}
        isSupervisor={isSupervisor}
        isUnique={isUnique}
        size={size}
      />

      {/* Premium Holographic Foil Shimmer for Supervisor & Unique Cards */}
      {(isSupervisor || isUnique) && (
        <div className="absolute inset-0 card-holo-shimmer z-10 pointer-events-none rounded-[1.3rem] overflow-hidden" />
      )}

      {/* 1. 3D FACETED SHIFT LENGTH HEX GEM (Top-Left, Hearthstone Mana Gem Style) */}
      <div 
        data-tutorial-stat="shift-cost"
        className={`ccg-shift-crystal-socket mana-crystal-rim ${isCompact ? 'ccg-shift-crystal-compact' : ''}`}
        title={`Shift Length: ${card.shiftCost}`}
      >
        <div className="ccg-shift-crystal-facet mana-crystal-facet">
          <span className="ccg-shift-crystal-number">{card.shiftCost}</span>
        </div>
      </div>

      {/* 2. TOP RIGHT: TOUCH-FRIENDLY INSPECT (i) BUTTON */}
      {onInspect && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onInspect();
          }}
          className="absolute top-1 right-1 z-30 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-slate-950/90 hover:bg-amber-500 text-slate-300 hover:text-slate-950 border border-white/20 flex items-center justify-center transition-colors shadow-md"
          title={`Inspect ${card.name} lore and specifications`}
          aria-label={`Inspect ${card.name}`}
        >
          <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
        </button>
      )}

      {/* 3. CARD HEADER BAR: Embossed Industrial Fantasy Nameplate */}
      <div className="bw-nameplate-plaque pt-2 sm:pt-2.5 px-2 pb-1 rounded-t-[1.2rem] z-20">
        <div className={`flex items-center justify-between pl-6 ${isUnique ? 'pr-12' : 'pr-3'}`}>
          <div 
            className={`font-black text-slate-100 ${expandAbilityText ? 'whitespace-normal text-[11.5px] sm:text-[13px]' : 'truncate text-[10px] sm:text-[11.5px]'} tracking-tight leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]`} 
            title={card.name}
          >
            {card.name}
          </div>
        </div>
        <div className="flex items-center justify-between gap-1 text-[7px] sm:text-[8px] pl-6 pr-1 mt-0.5 text-slate-300 font-bold uppercase tracking-wider min-w-0">
          <span
            className={`${getDepartmentColor(card.department).split(' ')[0]} truncate min-w-0`}
            title={getDepartmentTooltip(card.department)}
          >
            {getDepartmentDisplayName(card.department)}
          </span>
          <span className="text-slate-300 font-mono shrink-0">
            {getCardTypeDisplayName(card.cardType, false, card)}
          </span>
        </div>
      </div>

      {/* 4. SCULPTED ARTWORK APERTURE */}
      <div
        ref={artworkWindowRef}
        className={`ccg-artwork-window w-full shrink-0 ${expandAbilityText ? 'h-[96px] sm:h-[116px]' : isCompact ? 'h-[33%]' : isLarge ? 'h-[45%]' : 'h-[40%]'}`}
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
              if (artworkWindowRef.current) {
                const rect = artworkWindowRef.current.getBoundingClientRect();
                if (rect.width > 0 && rect.height > 0) {
                  setFrameAspectRatio(rect.width / rect.height);
                }
              }
            }}
            onError={() => setImageError(true)}
            draggable={false}
            referrerPolicy="no-referrer"
            className={
              useUnclippedCrop
                ? 'absolute max-w-none max-h-none pointer-events-none select-none filter contrast-105'
                : 'w-full h-full object-cover object-center pointer-events-none select-none filter contrast-105'
            }
            style={artworkImgStyle}
          />
        ) : (
          /* Graceful Thematic Illustration Fallback */
          <div className={`relative w-full h-full bg-gradient-to-br ${card.avatarGradient || 'from-amber-600 to-amber-900'} flex items-center justify-center overflow-hidden`}>
            {/* Thematic Background Pattern */}
            <div className="absolute inset-0 opacity-20 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:6px_6px]" />
            {isIncident && <div className="absolute inset-0 hazard-stripes-top opacity-15" />}
            
            {/* Procedural Vector Art Layer */}
            <div className="absolute inset-0 opacity-60">
              <CardArtFallback
                cardType={card.cardType}
                department={card.department}
                rarity={card.rarity}
                cardName={card.name}
                iconName={card.iconName}
                size={size}
              />
            </div>

            {/* Central Icon Asset */}
            <IconComp className={`${isCompact ? 'w-8 h-8' : isLarge ? 'w-16 h-16' : 'w-10 sm:w-12 h-10 sm:h-12'} text-white drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)] transform group-hover:scale-110 transition-transform duration-300 relative z-10`} />

            {/* Inset vignette shadow */}
            <div className="absolute inset-0 shadow-[inset_0_0_20px_rgba(0,0,0,0.7)] pointer-events-none" />
          </div>
        )}

        {/* Front Desk Guard Ribbon across artwork */}
        {card.isGuard && (
          <div className="absolute bottom-1 right-1.5 z-20 flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-950/95 text-blue-200 text-[7.5px] sm:text-[8.5px] font-black border border-blue-400 shadow-xl">
            <Shield className="w-2.5 h-2.5 fill-blue-400 text-blue-200" />
            <span>GUARD</span>
          </div>
        )}

        {/* Option A Stamina Buffer Ring Halo */}
        {hasBuffer && (
          <div className="absolute bottom-1 left-1.5 z-20 flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-cyan-950/95 text-cyan-300 text-[7.5px] sm:text-[8.5px] font-black border border-cyan-400 shadow-xl">
            <Zap className="w-2.5 h-2.5 fill-cyan-400 text-cyan-200" />
            <span>+{card.staminaBuffer} BUF</span>
          </div>
        )}
      </div>

      {/* 5. CENTER RIBBON WITH EMBEDDED RARITY DIAMOND */}
      <div className="relative w-full h-3 bg-gradient-to-r from-slate-950 via-slate-800 to-slate-950 border-y border-white/15 flex items-center justify-center z-20">
        <div className="absolute -top-1.5 z-30 flex items-center justify-center">
          <div 
            className={`ccg-rarity-diamond ${rarityDiamondClass} ${gemClass} flex items-center justify-center`}
            title={`Rarity: ${getRarityDisplayName(card.rarity)}`}
          >
            {isSupervisor && <Crown className="w-2.5 h-2.5 text-slate-950 fill-slate-950 transform -rotate-45" />}
          </div>
        </div>
      </div>

      {/* 6. ABILITY & FLAVOUR TEXT BOX (Work-Order Plaque) */}
      <div
        data-tutorial-stat="ability-box"
        className={`card-text-shield bw-work-order-plaque flex-1 ${expandAbilityText ? 'px-3 py-2 overflow-visible' : isCompact ? 'px-1.5 py-0.5 overflow-hidden' : 'px-2.5 py-1.5 overflow-hidden'} flex flex-col justify-between text-slate-200 leading-tight z-10 border-b border-white/5`}
      >
        <div>
          {/* Ability Title & Rule Text */}
          {card.abilityName && (
            <div className={`font-black text-amber-300 ${expandAbilityText ? 'text-[10.5px] sm:text-[11.5px] whitespace-normal' : isCompact ? 'text-[8px] truncate' : 'text-[8.5px] sm:text-[9.5px] truncate'} flex items-center gap-1`}>
              <span>{card.abilityName}:</span>
            </div>
          )}
          {(() => {
            const body = resolveCardBodyText(card);
            if (!body) return null;
            return (
              <p
                data-card-text-kind={body.isLore ? 'lore' : 'ability'}
                className={`${body.isLore ? 'italic text-slate-400' : 'text-slate-200'} ${expandAbilityText ? 'text-[10px] sm:text-[11px] leading-[1.35] whitespace-normal mt-0.5' : isCompact ? 'text-[7.5px] leading-[1.2] line-clamp-2 mt-0' : isLarge ? 'text-[8px] sm:text-[9px] leading-snug line-clamp-4 mt-0.5' : 'text-[8px] sm:text-[9px] leading-snug line-clamp-3 mt-0.5'}`}
              >
                {body.text}
              </p>
            );
          })()}
        </div>

        {/* Keywords & Flavor Quote */}
        <div className="mt-1">
          {card.keywords.length > 0 && (
            <div className="flex flex-wrap gap-1 mb-0.5">
              {(expandAbilityText ? card.keywords : card.keywords.slice(0, 2)).map((kw, i) => (
                <span key={i} className={`${expandAbilityText ? 'text-[8px] sm:text-[8.5px] px-1.5' : 'text-[6.5px] sm:text-[7.5px] px-1'} py-0.5 rounded bg-amber-950/80 text-amber-200 font-bold border border-amber-500/40 shadow-sm`}>
                  {kw}
                </span>
              ))}
            </div>
          )}
          {!isCompact && !expandAbilityText && card.abilityName && card.flavor && (
            <p className="text-[7px] sm:text-[7.5px] italic text-slate-400 truncate" title={card.flavor}>
              "{card.flavor}"
            </p>
          )}
        </div>
      </div>

      {/* 7. CARD FOOTER: CHARACTER STAT MEDALLIONS OR NON-CHARACTER BANNER */}
      {isCharacter ? (
        <div className="relative h-6 sm:h-7 bg-slate-950 border-t border-white/10 px-1 flex items-center justify-between rounded-b-[1.2rem] z-20">
          {/* Attack Spiked Star Medallion — Bottom Left */}
          <div 
            data-tutorial-stat="attack"
            className="ccg-stat-attack stat-medallion-attack"
            title={`Attack: ${card.attack ?? card.efficiency}`}
          >
            <span className="ccg-stat-attack-num">{card.attack ?? card.efficiency}</span>
          </div>

          {/* Optional compact center action (e.g. Deploy pill when selected in hand) */}
          {footerCenterAction && (
            <div className="flex-1 flex items-center justify-center px-1 z-30">
              {footerCenterAction}
            </div>
          )}

          {/* Health Sculpted Ruby Shield Medallion — Bottom Right */}
          <div 
            data-tutorial-stat="health"
            className={`ccg-stat-stamina stat-medallion-stamina ${hasBuffer ? 'ccg-stat-buffer stat-medallion-buffer' : ''}`}
            title={`Health: ${card.health ?? card.stamina} / ${card.maxHealth ?? card.maxStamina}${hasBuffer ? ` (+${card.healthBuffer ?? card.staminaBuffer} Buffer)` : ''}`}
          >
            <span className="ccg-stat-stamina-num">{card.health ?? card.stamina}</span>
          </div>
        </div>
      ) : (
        /* NON-CHARACTER CARD FOOTER BANNER */
        <div className="h-6 sm:h-7 bg-slate-950 border-t border-white/10 px-2 flex items-center justify-center text-[7.5px] sm:text-[8.5px] font-black uppercase tracking-wider rounded-b-[1.2rem] z-20">
          {footerCenterAction ? (
            footerCenterAction
          ) : (
            <>
              {isIncident && (
                <div className="flex items-center gap-1.5 text-rose-300">
                  <AlertTriangle className="w-3 h-3 text-red-400 shrink-0" />
                  <span>{card.templateId === SECRET_CARD_ID.JEFF_WINCH ? 'WEBCO (SPELL)' : 'DISRUPTIVE INCIDENT'}</span>
                </div>
              )}
              {isEquipment && (
                <div className="flex items-center gap-1.5 text-sky-300">
                  <Paperclip className="w-3 h-3 text-sky-400 shrink-0" />
                  <span>GEAR ATTACHMENT</span>
                </div>
              )}
              {isPolicy && (
                <div className="flex items-center gap-1.5 text-amber-300">
                  <ScrollText className="w-3 h-3 text-amber-400 shrink-0" />
                  <span>ADMINISTRATIVE DIRECTIVE</span>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 8. RESTING / EXHAUSTED INDICATOR (Non-obscuring badge so card text & abilities remain readable) */}
      {card.isExhausted && (
        <div
          data-testid="card-exhausted-badge"
          className="absolute top-2 left-1/2 -translate-x-1/2 z-30 pointer-events-none"
        >
          <div className="px-2.5 py-0.5 bg-slate-900/95 border border-amber-500/60 rounded-full text-amber-300 font-black text-[8px] sm:text-[9px] tracking-wider flex items-center gap-1 shadow-lg">
            <Lock className="w-2.5 h-2.5 text-amber-400" />
            <span>ON BREAK</span>
          </div>
        </div>
      )}

      {/* Custom Overlay (e.g. selection halo, reticle) */}
      {customOverlay}
    </div>
  );
};
