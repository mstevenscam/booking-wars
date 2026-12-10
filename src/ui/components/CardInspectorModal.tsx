/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Visual Milestone 3 — High-Fidelity Card Inspector Modal
 * 
 * Production-grade collectible card inspection view:
 * - High-resolution enlarged card presentation on the left.
 * - Comprehensive unclipped specifications, rules text, keywords, and satire lore on the right.
 * - Clear distinction of Card Type rules (Character vs Incident vs Equipment vs Policy).
 * - Option A Stamina Buffer and Front Desk Guard technical breakdowns.
 * - Keyboard (Escape) and click-outside dismissal.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  X, 
  Shield, 
  Swords, 
  Zap, 
  Info, 
  FileText, 
  CheckCircle2, 
  Crown, 
  AlertTriangle, 
  Paperclip, 
  ScrollText,
  Clock,
  Trash2,
  Move,
  RotateCw,
  Lock,
} from 'lucide-react';
import { GameViewCard, CardArtworkPositioning } from '../types';
import { CardView, getDepartmentColor, getDepartmentDisplayName, getDepartmentTooltip, getCardTypeDisplayName } from './CardView';
import { BUILT_IN_CARD_IDS } from '../archive/cardCompatibilityValidator';
import { PERMANENT_IMPORTED_CARD_IDS } from '../permanentImportedPack';
import { isSecretCardId } from '../secretCards';
import { getRarityDisplayName } from '../archive/cardAccessors';
import { ArtworkPositionEditorModal } from '../archive/ArtworkPositionEditorModal';
import { archiveStorage } from '../archive/storage';
import { cardBridge, CardBridge } from '../archive/cardBridge';

export type CardInspectSide = 'FRONT' | 'BACK';

/**
 * Resolves the archiveId associated with a card for back-image lookup.
 * Official built-in cards without a registered archive mapping return null.
 */
export function resolveCardBackArchiveId(
  card: Pick<GameViewCard, 'id' | 'templateId'>,
  bridge: CardBridge = cardBridge
): string | null {
  return bridge.getArchiveIdForCard(card.id) || bridge.getArchiveIdForCard(card.templateId) || null;
}

interface CardInspectorModalProps {
  card: GameViewCard | null;
  onClose: () => void;
  onDeleteCard?: (card: GameViewCard) => void;
  onUpdateCard?: (updatedCard: GameViewCard) => void;
  readOnly?: boolean;
  isLocked?: boolean;
  lockedHint?: string;
  bridge?: CardBridge;
  isChildModalOpen?: boolean;
}

export const CardInspectorModal: React.FC<CardInspectorModalProps> = ({ 
  card: initialCard, 
  onClose, 
  onDeleteCard,
  onUpdateCard,
  readOnly = false,
  isLocked = false,
  lockedHint,
  bridge = cardBridge,
  isChildModalOpen = false,
}) => {
  const [currentCard, setCurrentCard] = useState<GameViewCard | null>(initialCard);
  const [isPositionEditorOpen, setIsPositionEditorOpen] = useState(false);
  const [activeSide, setActiveSide] = useState<CardInspectSide>('FRONT');
  const [leasedBackImageUrl, setLeasedBackImageUrl] = useState<string | null>(null);
  const [backImageLoadFailed, setBackImageLoadFailed] = useState(false);

  useEffect(() => {
    setCurrentCard(initialCard);
    setActiveSide('FRONT');
    setBackImageLoadFailed(false);
  }, [initialCard]);

  // Resolve paired back artwork via existing CardBridge/CardArtworkManager lease system
  useEffect(() => {
    let cancelled = false;
    let acquiredArchiveId: string | null = null;

    setLeasedBackImageUrl(null);
    setBackImageLoadFailed(false);

    if (!currentCard) {
      return;
    }

    // If an explicit backImageUrl is already supplied on the card, no lease needed
    if (currentCard.backImageUrl && currentCard.backImageUrl.trim().length > 0) {
      return;
    }

    const archiveId = resolveCardBackArchiveId(currentCard, bridge);
    if (!archiveId) {
      return;
    }

    bridge.acquireArtwork(archiveId, 'BACK')
      .then((url) => {
        if (cancelled) {
          if (url) {
            bridge.releaseArtwork(archiveId, 'BACK');
          }
          return;
        }
        if (url) {
          acquiredArchiveId = archiveId;
          setLeasedBackImageUrl(url);
        }
      })
      .catch(() => {
        // Missing or unreadable back asset: degrade cleanly without showing a flip control
      });

    return () => {
      cancelled = true;
      if (acquiredArchiveId) {
        bridge.releaseArtwork(acquiredArchiveId, 'BACK');
        acquiredArchiveId = null;
      }
    };
  }, [currentCard?.id, currentCard?.templateId, currentCard?.backImageUrl, bridge]);

  const resolvedBackImageUrl =
    !backImageLoadFailed
      ? (currentCard?.backImageUrl && currentCard.backImageUrl.trim().length > 0
          ? currentCard.backImageUrl
          : leasedBackImageUrl)
      : null;

  const hasBackImage = Boolean(resolvedBackImageUrl);

  const toggleCardSide = useCallback(() => {
    if (!hasBackImage) return;
    setActiveSide((prev) => (prev === 'FRONT' ? 'BACK' : 'FRONT'));
  }, [hasBackImage]);

  useEffect(() => {
    if (!currentCard) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isPositionEditorOpen || isChildModalOpen) return;

      if (e.key === 'Escape') {
        onClose();
        return;
      }

      if (
        hasBackImage &&
        (e.key === 'f' || e.key === 'F') &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        const target = e.target as HTMLElement | null;
        const tagName = target?.tagName?.toLowerCase();
        if (tagName === 'input' || tagName === 'textarea' || tagName === 'select' || target?.isContentEditable) {
          return;
        }
        e.preventDefault();
        toggleCardSide();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentCard, onClose, isPositionEditorOpen, isChildModalOpen, hasBackImage, toggleCardSide]);

  if (!currentCard) return null;

  const card = currentCard;
  const isImported =
    !BUILT_IN_CARD_IDS.has(card.templateId) &&
    !BUILT_IN_CARD_IDS.has(card.id) &&
    !isSecretCardId(card.templateId) &&
    !isSecretCardId(card.id);
  const isPermanentImported =
    PERMANENT_IMPORTED_CARD_IDS.has(card.templateId) || PERMANENT_IMPORTED_CARD_IDS.has(card.id);

  const isCharacter = card.cardType === 'CHARACTER';
  const isIncident = card.cardType === 'INCIDENT';
  const isEquipment = card.cardType === 'EQUIPMENT';
  const isPolicy = card.cardType === 'POLICY';
  const hasBuffer = (card.staminaBuffer ?? 0) > 0;
  const showingBack = !isLocked && activeSide === 'BACK' && hasBackImage && resolvedBackImageUrl !== null;

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="card-inspector-title"
    >
      {/* Background click dismiss */}
      <div className="absolute inset-0" onClick={onClose} />

      <div className="relative z-10 w-full max-w-4xl bg-slate-950 border-2 border-amber-500/35 rounded-[2rem] shadow-[0_25px_70px_rgba(0,0,0,0.95)] overflow-hidden flex flex-col md:flex-row max-h-[90vh] overflow-y-auto">
        {/* Left: Card Display Studio Container */}
        <div className="bg-gradient-to-b from-slate-900 via-slate-950 to-stone-950 p-4 sm:p-6 lg:p-8 flex flex-col items-center justify-center gap-4 border-b md:border-b-0 md:border-r border-amber-500/20 shrink-0">
          {isLocked ? (
            <div
              data-testid="card-inspector-locked-preview"
              className="relative w-64 sm:w-72 h-92 sm:h-[410px] rounded-2xl border-2 border-[#b98b3a]/55 bg-gradient-to-b from-[#17120c] via-[#100d0a] to-[#080709] shadow-[0_18px_42px_rgba(0,0,0,0.9)] flex flex-col items-center justify-center p-6 text-center gap-4"
            >
              <div className="w-20 h-20 rounded-full border-2 border-[#d4af37]/60 bg-[#1c150c] flex items-center justify-center shadow-[0_0_24px_rgba(212,175,55,0.22)]">
                <Lock className="w-9 h-9 text-[#e7c86e]" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <span className="inline-block px-2.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/45 text-amber-200 text-[10px] font-black uppercase tracking-widest">
                  Locked Card
                </span>
                <p className="text-xs text-slate-300 leading-relaxed max-w-[200px]">
                  Identity and artwork remain sealed until unlocked in Story Mode.
                </p>
              </div>
            </div>
          ) : (
            <div className="transform scale-100 sm:scale-105 hover:scale-110 transition-transform duration-300">
              {showingBack ? (
                <div
                  data-testid="card-inspector-back-frame"
                  className="relative w-68 sm:w-76 h-96 sm:h-[430px] rounded-2xl border-2 border-amber-500/45 bg-slate-950 shadow-[0_18px_40px_rgba(0,0,0,0.85)] overflow-hidden flex items-center justify-center p-1.5"
                >
                  <img
                    data-testid="card-inspector-back-image"
                    src={resolvedBackImageUrl}
                    alt={`${card.name} — card back`}
                    className="w-full h-full object-contain rounded-xl select-none"
                    draggable={false}
                    onError={() => {
                      setBackImageLoadFailed(true);
                      setActiveSide('FRONT');
                    }}
                  />
                  <span
                    data-testid="card-inspector-side-badge"
                    className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-950/85 text-amber-300 border border-amber-500/40 shadow"
                  >
                    Back
                  </span>
                </div>
              ) : (
                <CardView card={card} size="large" isInteractable={false} />
              )}
            </div>
          )}

          {!isLocked && hasBackImage && (
            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                data-testid="card-inspector-flip-button"
                onClick={toggleCardSide}
                aria-pressed={showingBack}
                aria-label={showingBack ? `View front of ${card.name}` : `View back of ${card.name}`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-200 hover:text-amber-100 text-xs font-bold border border-amber-500/45 shadow-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span>{showingBack ? 'View Front' : 'View Back'}</span>
              </button>
              <span className="text-[10px] text-slate-400 tracking-wide">
                Viewing {showingBack ? 'Back' : 'Front'} · Press F to flip
              </span>
            </div>
          )}
        </div>

        {/* Right: Detailed Specification & Lore */}
        <div className="p-4 sm:p-6 lg:p-8 flex-1 flex flex-col justify-between overflow-y-auto">
          <div>
            {/* Header bar */}
            <div className="flex items-start justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span
                    title={getDepartmentTooltip(card.department)}
                    aria-label={getDepartmentTooltip(card.department)}
                    className={`px-2 py-0.5 rounded border uppercase tracking-wider text-[10px] ${getDepartmentColor(card.department)}`}
                  >
                    {getDepartmentDisplayName(card.department)}
                    {card.department === 'CHAOS' && (
                      <span
                        data-testid="chaos-department-legend"
                        className="ml-1 font-normal normal-case opacity-85"
                      >
                        (Chaos)
                      </span>
                    )}
                  </span>
                  <span
                    data-testid="card-inspector-provenance-badge"
                    className={`px-2 py-0.5 rounded border uppercase tracking-wider text-[10px] ${
                      !isImported
                        ? 'bg-amber-950/60 text-amber-200 border-amber-500/45'
                        : isPermanentImported
                          ? 'bg-emerald-950/55 text-emerald-200 border-emerald-500/45'
                          : 'bg-cyan-950/55 text-cyan-200 border-cyan-500/45'
                    }`}
                  >
                    {!isImported
                      ? 'Official Set 1'
                      : isPermanentImported
                        ? 'Physical Archive'
                        : 'Custom Archive'}
                  </span>
                  <span className="text-slate-400 font-mono text-[11px] uppercase">
                    {getRarityDisplayName(card.rarity)} · {getCardTypeDisplayName(card.cardType, true, card)}
                  </span>
                </div>
                <h2 id="card-inspector-title" className="text-2xl sm:text-3xl font-black text-slate-100 mt-1 tracking-tight">
                  {isLocked ? 'Locked Card Entry' : card.name}
                </h2>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-700 transition-colors cursor-pointer"
                title="Close (Esc)"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isLocked ? (
              <div
                data-testid="card-inspector-locked-details"
                className="mt-6 space-y-4"
              >
                <div className="p-5 rounded-2xl border border-amber-500/35 bg-amber-950/20 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300">
                    <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Unlock Required via Story Mode</span>
                  </div>
                  <p className="text-sm text-slate-200 leading-relaxed">
                    {lockedHint || 'Complete Story Mode encounters to unlock this card for Collection, Deck Builder, and Quick Play.'}
                  </p>
                </div>
              </div>
            ) : (
              <>
            {/* Tactical Stat Overview (Intelligent by Card Type) */}
            {isCharacter ? (
              <div className="grid grid-cols-3 gap-3 mt-5">
                <div className="bg-slate-900/90 p-3 rounded-xl border border-slate-800 flex flex-col items-center">
                  <span className="text-[10px] text-slate-400 uppercase font-bold flex items-center gap-1">
                    <Zap className="w-3 h-3 text-cyan-400" /> Shift Length
                  </span>
                  <span className="text-xl font-black text-cyan-400 font-mono mt-0.5">{card.shiftCost}</span>
                </div>
                <div className="bg-slate-900/90 p-3 rounded-xl border border-slate-800 flex flex-col items-center">
                  <span className="text-[10px] text-slate-400 uppercase font-bold flex items-center gap-1">
                    <Swords className="w-3 h-3 text-red-400" /> Attack
                  </span>
                  <span className="text-xl font-black text-red-400 font-mono mt-0.5">{card.attack !== undefined ? card.attack : card.efficiency}</span>
                </div>
                <div className="bg-slate-900/90 p-3 rounded-xl border border-slate-800 flex flex-col items-center">
                  <span className="text-[10px] text-slate-400 uppercase font-bold flex items-center gap-1">
                    <Shield className="w-3 h-3 text-emerald-400" /> Health
                  </span>
                  <span className="text-xl font-black text-emerald-400 font-mono mt-0.5">
                    {card.health !== undefined ? card.health : card.stamina} / {card.maxHealth !== undefined ? card.maxHealth : card.maxStamina}
                  </span>
                </div>
              </div>
            ) : (
              /* Non-Character Tactical Overview */
              <div className="grid grid-cols-2 gap-3 mt-5">
                <div className="bg-slate-900/90 p-3 rounded-xl border border-slate-800 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg mana-crystal-facet flex items-center justify-center text-white font-mono font-black text-lg">
                    {card.shiftCost}
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase font-bold">Shift Length</div>
                    <div className="text-xs text-cyan-300 font-medium">Authorization Budget</div>
                  </div>
                </div>

                <div className="bg-slate-900/90 p-3 rounded-xl border border-slate-800 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-amber-400">
                    {isIncident && <AlertTriangle className="w-5 h-5 text-red-400" />}
                    {isEquipment && <Paperclip className="w-5 h-5 text-sky-400" />}
                    {isPolicy && <ScrollText className="w-5 h-5 text-amber-400" />}
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase font-bold">Card Classification</div>
                    <div className="text-xs text-slate-200 font-medium">
                      {isIncident ? 'One-Shot Incident Spell' : isEquipment ? 'Permanent Attachment' : 'Administrative Mandate'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Active Ability Explanation */}
            {card.abilityName && (
              <div className="mt-5 p-4 bg-amber-950/20 border border-amber-500/30 rounded-2xl">
                <div className="flex items-center gap-1.5 text-xs font-black text-amber-400 uppercase tracking-wide">
                  <Info className="w-4 h-4" />
                  <span>SPECIAL ABILITY: {card.abilityName}</span>
                </div>
                <p className="text-sm text-slate-200 mt-1.5 leading-relaxed">
                  {card.abilityDesc}
                </p>
              </div>
            )}

            {/* Option A Health Buffer Details */}
            {hasBuffer && (
              <div className="mt-3.5 p-3.5 bg-cyan-950/20 border border-cyan-500/30 rounded-2xl text-xs">
                <div className="font-bold text-cyan-400 flex items-center gap-1.5 uppercase tracking-wide text-[11px]">
                  <Shield className="w-3.5 h-3.5" />
                  <span>Health Buffer (+{card.healthBuffer ?? card.staminaBuffer} BUF)</span>
                </div>
                <p className="text-slate-300 mt-1 text-xs leading-relaxed">
                  Ablative temporary health that absorbs incoming combat and ability damage first.
                  Expires at End of Shift and cleanly clamps to the card template maximum.
                </p>
              </div>
            )}

            {/* Tactical Keywords */}
            {card.keywords.length > 0 && (
              <div className="mt-4">
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  Tactical Keywords
                </span>
                <div className="flex flex-wrap gap-2 mt-1.5">
                  {card.keywords.map((kw: string, i: number) => (
                    <div
                      key={i}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs font-medium text-amber-200 flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" />
                      <span>{kw}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Flavor Text Lore */}
            <div className="mt-5 p-4 bg-slate-900/60 border border-slate-800 rounded-2xl">
              <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider flex items-center gap-1">
                <FileText className="w-3.5 h-3.5" /> Booking Centre Archive Lore
              </span>
              <p
                data-testid="inspector-card-lore"
                className="text-xs italic text-slate-400 mt-1.5 leading-relaxed"
              >
                {card.flavor}
              </p>
            </div>
              </>
            )}
          </div>

          {/* Modal Footer Controls */}
          <div className="mt-6 pt-4 border-t border-slate-800/80 flex justify-between items-center text-xs text-slate-400">
            <span className="font-mono text-[11px]">
              {isLocked ? (
                <span>Status: Locked</span>
              ) : (
                <>
                  Template: <code className="text-slate-200">{card.templateId}</code>
                </>
              )}
            </span>
            <div className="flex items-center gap-2">
              {!isLocked && !readOnly && isImported && card.imageUrl && (
                <button
                  type="button"
                  onClick={() => setIsPositionEditorOpen(true)}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-amber-300 font-bold rounded-xl border border-amber-500/40 transition-colors flex items-center gap-1.5 shadow-md cursor-pointer"
                  title="Reposition and zoom artwork"
                >
                  <Move className="w-3.5 h-3.5 text-amber-400" />
                  <span>Adjust Framing</span>
                </button>
              )}
              {!isLocked && !readOnly && onDeleteCard && isImported && !isPermanentImported && (
                <button
                  type="button"
                  onClick={() => onDeleteCard(card)}
                  className="px-4 py-2 bg-rose-950/70 hover:bg-rose-900 text-rose-300 font-bold rounded-xl border border-rose-500/40 transition-colors flex items-center gap-1.5 shadow-md cursor-pointer"
                  title="Remove this card from your playable collection (preserves archive scan)"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Remove from Collection</span>
                </button>
              )}
              <button
                onClick={onClose}
                className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold rounded-xl border border-slate-600 transition-colors shadow-md cursor-pointer"
              >
                Close Inspection
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Artwork Positioning Modal */}
      {isImported && card.imageUrl && (
        <ArtworkPositionEditorModal
          isOpen={isPositionEditorOpen}
          imageUrl={card.imageUrl}
          cardName={card.name}
          initialPositioning={card.artworkPositioning}
          onApply={async (newPos) => {
            try {
              const existing = (await archiveStorage.getPlayableCard(card.id)) || (await archiveStorage.getPlayableCard(card.templateId));
              if (existing) {
                const updated = {
                  ...existing,
                  artworkPositioning: newPos,
                  updatedAt: new Date().toISOString()
                };
                await archiveStorage.savePlayableCard(updated);
                cardBridge.registerCardPositioning(updated.playableCardId, newPos);
              }
              const updatedViewCard: GameViewCard = {
                ...card,
                artworkPositioning: newPos,
              };
              setCurrentCard(updatedViewCard);
              if (onUpdateCard) {
                onUpdateCard(updatedViewCard);
              }
            } catch (err) {
              console.error('Failed to update card artwork positioning:', err);
            }
          }}
          onClose={() => setIsPositionEditorOpen(false)}
        />
      )}
    </div>
  );
};
