/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Create Playable Digital Card Definition Modal
 * 
 * Rules:
 * - One historical card can spawn multiple playable variations.
 * - Changing or deleting playable card definitions NEVER modifies the source scan.
 * - Live real-time CardView preview on the right.
 */

import React, { useState, useEffect } from 'react';
import { 
  X, 
  Sparkles, 
  Plus, 
  Layers, 
  Swords, 
  Shield, 
  Zap, 
  Award,
  Save,
  Check,
  Move,
  Maximize2
} from 'lucide-react';
import { HistoricalCardArchive, PlayableCardDefinition, CardArtworkPositioning } from './types';
import { normalizeCardRarity, isSupervisorCard, isUniqueCard } from './cardAccessors';
import { CardType, CardRarity, Department, GameViewCard } from '../types';
import { archiveStorage } from './storage';
import { cardBridge } from './cardBridge';
import { CardView } from '../components/CardView';
import { CREATION_OFFICIAL_ABILITIES_CATALOG } from '../../engine/abilities';
import { ArtworkPositionEditorModal } from './ArtworkPositionEditorModal';
import { DEFAULT_ARTWORK_POSITIONING } from './artworkPositioning';
import { isLegacyPlaceholderLore, pickRandomUpcomingLore } from './defaultLorePhrases';

interface CreatePlayableCardModalProps {
  archiveRecord: HistoricalCardArchive | null;
  isOpen: boolean;
  onClose: () => void;
  onCardCreated: (playableCard: PlayableCardDefinition) => void;
  initialPlayableCard?: PlayableCardDefinition | null;
  onCardUpdated?: (playableCard: PlayableCardDefinition) => void;
}

export const CreatePlayableCardModal: React.FC<CreatePlayableCardModalProps> = ({
  archiveRecord,
  isOpen,
  onClose,
  onCardCreated,
  initialPlayableCard,
  onCardUpdated
}) => {
  const [displayName, setDisplayName] = useState('');
  const [variationName, setVariationName] = useState('Standard Roster');
  const [cardType, setCardType] = useState<CardType>('CHARACTER');
  const [rarity, setRarity] = useState<CardRarity>('COMMON');
  const [isSupervisorRole, setIsSupervisorRole] = useState(false);
  const [isFacultyRole, setIsFacultyRole] = useState(false);
  const [isUniqueDesignation, setIsUniqueDesignation] = useState(false);
  const [department, setDepartment] = useState<Department>('TECH');
  const [shiftCost, setShiftCost] = useState(3);
  const [efficiency, setEfficiency] = useState(3);
  const [stamina, setStamina] = useState(4);
  const [keywordsStr, setKeywordsStr] = useState('Staging Order 1');
  const [abilityId, setAbilityId] = useState<string | null>(null);
  const [abilityName, setAbilityName] = useState('');
  const [abilityDesc, setAbilityDesc] = useState('');
  const [fallbackLore, setFallbackLore] = useState<string>(() => pickRandomUpcomingLore());
  const [flavor, setFlavor] = useState('');
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [artworkPositioning, setArtworkPositioning] = useState<CardArtworkPositioning | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!archiveRecord) return;

    const nextFallback = pickRandomUpcomingLore();
    setFallbackLore(nextFallback);

    if (initialPlayableCard) {
      setDisplayName(initialPlayableCard.displayName);
      setVariationName(initialPlayableCard.variationName);
      setCardType(initialPlayableCard.cardType);
      setRarity((normalizeCardRarity(initialPlayableCard.rarity) || 'UNASSIGNED') as CardRarity);
      const initIsSup = isSupervisorCard(initialPlayableCard);
      const initSubtype = typeof (initialPlayableCard as any)?.subtype === 'string'
        ? (initialPlayableCard as any).subtype.trim().toUpperCase()
        : '';
      const initIsFac = !initIsSup && (initSubtype === 'FACULTY' || (initialPlayableCard.keywords || []).includes('Tenured Immunity'));
      setIsSupervisorRole(initIsSup);
      setIsFacultyRole(initIsFac);
      setIsUniqueDesignation(isUniqueCard(initialPlayableCard));
      setDepartment(initialPlayableCard.department);
      setShiftCost(initialPlayableCard.shiftCost);
      setEfficiency(initialPlayableCard.efficiency);
      setStamina(initialPlayableCard.stamina);
      setKeywordsStr((initialPlayableCard.keywords || []).join(', '));
      setAbilityId(initialPlayableCard.abilityId || null);
      setAbilityName(initialPlayableCard.abilityName || '');
      setAbilityDesc(initialPlayableCard.abilityDesc || '');
      const existingFlavor = initialPlayableCard.flavor?.trim() || '';
      setFlavor(isLegacyPlaceholderLore(existingFlavor) ? nextFallback : existingFlavor);
      setArtworkPositioning(initialPlayableCard.artworkPositioning ? { ...initialPlayableCard.artworkPositioning } : null);
    } else {
      // Clean name from filename
      const clean = archiveRecord.originalFileName
        .replace(/\.[^/.]+$/, '')
        .replace(/^[0-9_-]+/, '') // strip leading year
        .replace(/[_-]+/g, ' ')
        .trim();

      setDisplayName(clean || 'New Booking Specialist');
      setVariationName('Standard Roster');
      setCardType(archiveRecord.classification === 'PHOTOSHOP_TEMPLATE' ? 'CHARACTER' : 'CHARACTER');
      setRarity('COMMON');
      setIsSupervisorRole(false);
      setIsFacultyRole(false);
      setIsUniqueDesignation(false);
      setDepartment('TECH');
      setShiftCost(3);
      setEfficiency(3);
      setStamina(4);
      setKeywordsStr('');
      setAbilityId(null);
      setAbilityName('');
      setAbilityDesc('');
      const extractedFlavor = archiveRecord.metadata?.aiExtractedFlavor?.trim();
      setFlavor(
        extractedFlavor && !isLegacyPlaceholderLore(extractedFlavor)
          ? extractedFlavor
          : nextFallback
      );
      setArtworkPositioning(archiveRecord.metadata?.artworkPositioning ? { ...archiveRecord.metadata.artworkPositioning } : null);
    }

    let cancelled = false;
    let activeUrl: string | null = null;
    const loadBinary = async () => {
      const blob = await archiveStorage.getArchiveBinary(archiveRecord.archiveId);
      if (cancelled) return;
      if (blob && archiveRecord.classification === 'CARD_ARTWORK') {
        activeUrl = URL.createObjectURL(blob);
        if (cancelled) {
          URL.revokeObjectURL(activeUrl);
          activeUrl = null;
          return;
        }
        setImageUrl(activeUrl);
      } else {
        setImageUrl(undefined);
      }
    };

    loadBinary();

    return () => {
      cancelled = true;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [archiveRecord, initialPlayableCard]);

  if (!isOpen || !archiveRecord) return null;

  // Synthesize GameViewCard for real-time live preview
  const previewCard: GameViewCard = {
    id: 'preview-card',
    templateId: 'preview-template',
    name: displayName || 'Untitled Card',
    cardType,
    rarity,
    isSupervisor: cardType === 'CHARACTER' && isSupervisorRole ? true : undefined,
    isUnique: isUniqueDesignation ? true : undefined,
    subtype:
      cardType === 'CHARACTER'
        ? isSupervisorRole
          ? 'SUPERVISOR'
          : isFacultyRole
            ? 'FACULTY'
            : undefined
        : undefined,
    isWorkStudy: cardType === 'CHARACTER' && !isSupervisorRole && !isFacultyRole ? true : undefined,
    department,
    shiftCost,
    attack: efficiency,
    health: stamina,
    maxHealth: stamina,
    efficiency,
    stamina,
    maxStamina: stamina,
    keywords: keywordsStr.split(',').map(s => s.trim()).filter(Boolean),
    abilityName: abilityName.trim() || undefined,
    abilityDesc: abilityDesc.trim() || undefined,
    flavor: flavor.trim() || fallbackLore,
    avatarGradient: 'from-amber-600 to-amber-900',
    iconName: 'Wrench',
    imageUrl,
    artworkPositioning: artworkPositioning ? { ...artworkPositioning } : undefined,
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setIsSaving(true);

    try {
      const playableCardId = initialPlayableCard 
        ? initialPlayableCard.playableCardId 
        : `play-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const trimmedName = displayName.trim() || 'Untitled Card';
      const normalizedSavedRarity = (normalizeCardRarity(rarity) || rarity) as CardRarity;
      const parsedKeywords = keywordsStr.split(',').map(s => s.trim()).filter(Boolean);
      const existingSubtype = typeof (initialPlayableCard as any)?.subtype === 'string'
        ? (initialPlayableCard as any).subtype.trim()
        : undefined;
      const existingIsWorkStudy = (initialPlayableCard as any)?.isWorkStudy;
      const isSupervisorFlag = cardType === 'CHARACTER' && isSupervisorRole;
      const isFacultyCard = cardType === 'CHARACTER' && !isSupervisorFlag && isFacultyRole;
      const hasOtherExplicitNonWsSubtype = cardType === 'CHARACTER' && !isSupervisorFlag && !isFacultyCard && Boolean(
        existingSubtype && existingSubtype !== 'WORK_STUDY' && existingSubtype !== 'SUPERVISOR' && existingSubtype !== 'FACULTY'
      );
      const preserveExplicitNonWsFlag = existingIsWorkStudy === false && existingSubtype !== 'SUPERVISOR' && existingSubtype !== 'FACULTY';
      const isExplicitlyNonWorkStudy = cardType === 'CHARACTER' && !isSupervisorFlag && (
        isFacultyCard || hasOtherExplicitNonWsSubtype || preserveExplicitNonWsFlag
      );
      const isWorkStudyCharacter = cardType === 'CHARACTER' && !isSupervisorFlag && !isExplicitlyNonWorkStudy;
      const savedPlayableCard: PlayableCardDefinition = {
        playableCardId,
        archiveId: archiveRecord.archiveId,
        displayName: trimmedName,
        variationName: variationName.trim() || 'Standard',
        cardType,
        rarity: normalizedSavedRarity,
        ...(isUniqueDesignation ? { isUnique: true } : {}),
        department,
        shiftCost,
        attack: (cardType === 'CHARACTER' || cardType === 'EQUIPMENT') ? efficiency : 0,
        health: (cardType === 'CHARACTER' || cardType === 'EQUIPMENT') ? stamina : 0,
        maxHealth: (cardType === 'CHARACTER' || cardType === 'EQUIPMENT') ? stamina : 0,
        efficiency: (cardType === 'CHARACTER' || cardType === 'EQUIPMENT') ? efficiency : 0,
        stamina: (cardType === 'CHARACTER' || cardType === 'EQUIPMENT') ? stamina : 0,
        maxStamina: (cardType === 'CHARACTER' || cardType === 'EQUIPMENT') ? stamina : 0,
        keywords: parsedKeywords,
        abilityId: abilityId || null,
        abilityName: abilityName.trim() || null,
        abilityDesc: abilityDesc.trim() || null,
        flavor: flavor.trim() || fallbackLore,
        artworkPositioning: artworkPositioning ? { ...artworkPositioning } : undefined,
        isActive: true,
        createdAt: initialPlayableCard ? initialPlayableCard.createdAt : new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        ...(isSupervisorFlag && cardType === 'CHARACTER'
          ? ({ isSupervisor: true, isWorkStudy: false, subtype: 'SUPERVISOR' } as any)
          : isFacultyCard
            ? ({ isWorkStudy: false, subtype: 'FACULTY' } as any)
            : isWorkStudyCharacter
              ? ({ isWorkStudy: true, subtype: 'WORK_STUDY' } as any)
              : cardType === 'CHARACTER' && (hasOtherExplicitNonWsSubtype || preserveExplicitNonWsFlag)
                ? ({
                    isWorkStudy: false,
                    ...(hasOtherExplicitNonWsSubtype && existingSubtype ? { subtype: existingSubtype } : {}),
                  } as any)
                : {}),
      };

      await archiveStorage.savePlayableCard(savedPlayableCard);
      if (savedPlayableCard.artworkPositioning) {
        cardBridge.registerCardPositioning(savedPlayableCard.playableCardId, savedPlayableCard.artworkPositioning);
      }
      if (initialPlayableCard && onCardUpdated) {
        onCardUpdated(savedPlayableCard);
      } else {
        onCardCreated(savedPlayableCard);
      }
      onClose();
    } catch (err: any) {
      console.error('Failed to save playable card:', err);
      setSaveError(err?.message || 'Failed to persist card definition.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="absolute inset-0" onClick={onClose} />

      <div className="relative z-10 w-full max-w-4xl bg-slate-900 border-2 border-slate-700/80 rounded-[2rem] shadow-2xl overflow-hidden flex flex-col md:flex-row max-h-[92vh]">
        {/* Form Container (Left) */}
        <div className="p-6 overflow-y-auto flex-1 max-h-[85vh]">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div>
              <span className="text-[10px] font-black uppercase text-amber-400">
                {initialPlayableCard ? 'Edit Digital Card' : 'Spawn Digital Card'}
              </span>
              <h2 className="text-xl font-black text-slate-100">
                {initialPlayableCard ? 'Edit Playable Card Definition' : 'Create Playable Card Definition'}
              </h2>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
            {/* Source Reference Note */}
            <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400 flex items-center gap-2">
              <span className="font-bold text-amber-300">Source Asset:</span>
              <span className="font-mono truncate">{archiveRecord.originalFileName}</span>
            </div>

            {/* Display Name & Variation Name */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                  Card Display Name
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Sarah, Cable Wrangler"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-slate-200 focus:outline-hidden focus:border-amber-400"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                  Variation Edition
                </label>
                <input
                  type="text"
                  required
                  value={variationName}
                  onChange={(e) => setVariationName(e.target.value)}
                  placeholder="e.g. Standard Roster, Alt-Art Promo"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-slate-200 focus:outline-hidden focus:border-amber-400"
                />
              </div>
            </div>

            {/* Card Type, Department & Rarity */}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                  Card Type
                </label>
                <select
                  value={cardType}
                  onChange={(e) => setCardType(e.target.value as CardType)}
                  className="w-full px-2 py-2 bg-slate-950 border border-slate-700 rounded-xl text-slate-200"
                >
                  <option value="CHARACTER">Work Study</option>
                  <option value="INCIDENT">Webco (spell)</option>
                  <option value="EQUIPMENT">Equipment</option>
                  <option value="POLICY">Policy</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                  Department
                </label>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value as Department)}
                  className="w-full px-2 py-2 bg-slate-950 border border-slate-700 rounded-xl text-slate-200"
                >
                  <option value="TECH">Student</option>
                  <option value="ADMIN">Tech</option>
                  <option value="FACILITIES">Anti Workstudy</option>
                  <option value="BOOKING">CHAOS</option>
                  <option value="CHAOS">1/1</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                  Rarity
                </label>
                <select
                  value={rarity}
                  onChange={(e) => setRarity(e.target.value as CardRarity)}
                  className="w-full px-2 py-2 bg-slate-950 border border-slate-700 rounded-xl text-slate-200"
                >
                  <option value="COMMON">Common</option>
                  <option value="UNCOMMON">Uncommon</option>
                  <option value="RARE">Rare</option>
                  <option value="UNASSIGNED">Unassigned</option>
                </select>
              </div>
            </div>

            {/* Independent Classification & UNIQUE Designation Controls */}
            <div className="flex flex-wrap items-center gap-4 px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800">
              {cardType === 'CHARACTER' && (
                <>
                  <label className="flex items-center gap-2 text-xs text-amber-200 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isSupervisorRole}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setIsSupervisorRole(checked);
                        if (checked) setIsFacultyRole(false);
                      }}
                      className="rounded border-slate-600"
                    />
                    <span>Supervisor Classification</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-emerald-200 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isFacultyRole}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setIsFacultyRole(checked);
                        if (checked) setIsSupervisorRole(false);
                      }}
                      className="rounded border-slate-600"
                    />
                    <span>Faculty Classification</span>
                  </label>
                </>
              )}
              <label className="flex items-center gap-2 text-xs text-cyan-200 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isUniqueDesignation}
                  onChange={(e) => setIsUniqueDesignation(e.target.checked)}
                  className="rounded border-slate-600"
                />
                <span>UNIQUE Designation</span>
              </label>
            </div>

            {/* Shift Length, Efficiency, Stamina */}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                  Shift Length
                </label>
                <input
                  type="number"
                  min="0"
                  max="10"
                  value={shiftCost}
                  onChange={(e) => setShiftCost(parseInt(e.target.value, 10) || 0)}
                  className="w-full px-2 py-2 bg-slate-950 border border-slate-700 rounded-xl text-slate-200 font-mono text-center font-bold"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                  {cardType === 'EQUIPMENT' ? '+Attack Bonus' : 'Attack'}
                </label>
                <input
                  type="number"
                  min="0"
                  max="10"
                  disabled={cardType !== 'CHARACTER' && cardType !== 'EQUIPMENT'}
                  value={(cardType === 'CHARACTER' || cardType === 'EQUIPMENT') ? efficiency : 0}
                  onChange={(e) => setEfficiency(parseInt(e.target.value, 10) || 0)}
                  className="w-full px-2 py-2 bg-slate-950 border border-slate-700 rounded-xl text-slate-200 font-mono text-center font-bold disabled:opacity-40"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                  {cardType === 'EQUIPMENT' ? '+Health Bonus' : 'Health'}
                </label>
                <input
                  type="number"
                  min={cardType === 'EQUIPMENT' ? '0' : '1'}
                  max="15"
                  disabled={cardType !== 'CHARACTER' && cardType !== 'EQUIPMENT'}
                  value={(cardType === 'CHARACTER' || cardType === 'EQUIPMENT') ? stamina : 0}
                  onChange={(e) => setStamina(parseInt(e.target.value, 10) || 0)}
                  className="w-full px-2 py-2 bg-slate-950 border border-slate-700 rounded-xl text-slate-200 font-mono text-center font-bold disabled:opacity-40"
                />
              </div>
            </div>

            {/* Keywords */}
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                Keywords (comma separated)
              </label>
              <input
                type="text"
                value={keywordsStr}
                onChange={(e) => setKeywordsStr(e.target.value)}
                placeholder="Front Desk Guard, Rapid Solder"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-slate-200 focus:outline-hidden"
              />
            </div>

            {/* Ability */}
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-bold uppercase text-amber-400 block">
                  Special Ability (Optional)
                </label>
                <span className="text-[10px] text-slate-500">Official Presets</span>
              </div>

              {/* Official Ability Preset Selector (filtered to verified functional abilities, keyed by preset ID) */}
              <div>
                <select
                  value={abilityId && CREATION_OFFICIAL_ABILITIES_CATALOG.some(a => a.id === abilityId) ? abilityId : ""}
                  onChange={(e) => {
                    const preset = CREATION_OFFICIAL_ABILITIES_CATALOG.find(a => a.id === e.target.value);
                    if (preset) {
                      setAbilityId(preset.id);
                      setAbilityName(preset.name);
                      setAbilityDesc(preset.description);
                    }
                  }}
                  className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-slate-200 text-xs mb-1"
                >
                  <option value="">{abilityId ? 'Official Preset Selected' : 'Choose Official Ability Preset...'}</option>
                  <optgroup label="Offensive Abilities">
                    {CREATION_OFFICIAL_ABILITIES_CATALOG.filter(a => a.category === 'OFFENSIVE').map(a => (
                      <option key={a.id} value={a.id}>{a.name} — {a.action}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Defensive Abilities">
                    {CREATION_OFFICIAL_ABILITIES_CATALOG.filter(a => a.category === 'DEFENSIVE').map(a => (
                      <option key={a.id} value={a.id}>{a.name} — {a.action}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Support Abilities">
                    {CREATION_OFFICIAL_ABILITIES_CATALOG.filter(a => a.category === 'SUPPORT').map(a => (
                      <option key={a.id} value={a.id}>{a.name} — {a.action}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Disruption Abilities">
                    {CREATION_OFFICIAL_ABILITIES_CATALOG.filter(a => a.category === 'DISRUPTION').map(a => (
                      <option key={a.id} value={a.id}>{a.name} — {a.action}</option>
                    ))}
                  </optgroup>
                </select>
              </div>

              {/* Engine Integration Status Badge */}
              {abilityName.trim() && (
                <div className="flex items-center justify-between px-2 py-1 rounded bg-slate-900 border border-slate-800 text-[10px]">
                  <span className="text-slate-400">Engine Integration:</span>
                  {abilityId ? (
                    <span className="text-emerald-400 font-mono font-bold flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> Linked to {abilityId}
                    </span>
                  ) : (
                    <span className="text-amber-400 italic">
                      Custom Free-Text (Cosmetic / Archive Only)
                    </span>
                  )}
                </div>
              )}

              <input
                type="text"
                value={abilityName}
                onChange={(e) => {
                  const val = e.target.value;
                  setAbilityName(val);
                  const matchingPreset = CREATION_OFFICIAL_ABILITIES_CATALOG.find(
                    a => a.name.toLowerCase() === val.trim().toLowerCase()
                  );
                  setAbilityId(matchingPreset ? matchingPreset.id : null);
                }}
                placeholder="Ability Name (e.g. Gaffer Tape Patch)"
                className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-slate-200"
              />
              <textarea
                value={abilityDesc}
                onChange={(e) => setAbilityDesc(e.target.value)}
                placeholder="Ability Description (e.g. Restore 3 Health to target friendly character.)"
                className="w-full h-14 px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-slate-200 resize-none text-xs"
              />
            </div>

            {/* Flavor Text */}
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                Satirical Lore / Flavor Text
              </label>
              <textarea
                value={flavor}
                onChange={(e) => setFlavor(e.target.value)}
                placeholder="Satirical quote or archive background..."
                className="w-full h-14 px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-slate-200 resize-none text-xs italic"
              />
            </div>

            {saveError && (
              <div className="p-2.5 rounded-xl bg-red-950/80 border border-red-700/60 text-[11px] text-red-200">
                {saveError}
              </div>
            )}

            {/* Action buttons */}
            <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 font-bold"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isSaving}
                className="px-6 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black flex items-center gap-1.5 shadow-lg"
              >
                <Save className="w-4 h-4" /> {isSaving ? 'Saving...' : 'Save Playable Card'}
              </button>
            </div>
          </form>
        </div>

        {/* Live Preview Pane (Right) */}
        <div className="p-6 bg-slate-950 border-t md:border-t-0 md:border-l border-slate-800 flex flex-col items-center justify-center md:w-80 shrink-0">
          <div className="text-[10px] uppercase font-black text-amber-400 tracking-wider mb-3">
            Real-Time Card Preview
          </div>
          <div className="transform scale-95 sm:scale-100">
            <CardView card={previewCard} size="standard" isInteractable={false} />
          </div>

          {imageUrl && (
            <button
              type="button"
              onClick={() => setIsEditorOpen(true)}
              className="mt-3.5 w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-500/40 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-md hover:border-amber-400 cursor-pointer"
            >
              <Move className="w-3.5 h-3.5 text-amber-400" />
              <span>Position & Crop Artwork</span>
            </button>
          )}

          <p className="text-[10px] text-slate-500 text-center mt-3 max-w-[200px]">
            This digital playable card variation will link back to the original physical scan.
          </p>
        </div>
      </div>

      {/* Interactive Artwork Positioning Modal */}
      {imageUrl && (
        <ArtworkPositionEditorModal
          isOpen={isEditorOpen}
          imageUrl={imageUrl}
          cardName={displayName || 'Card Artwork'}
          initialPositioning={artworkPositioning}
          onApply={(newPos) => setArtworkPositioning(newPos)}
          onClose={() => setIsEditorOpen(false)}
        />
      )}
    </div>
  );
};
