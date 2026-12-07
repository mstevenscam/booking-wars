/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase DS-2F-1 — Atomic Card Scan Linking Modal
 *
 * Allows users to manually pair two existing historical archive records
 * as the FRONT and BACK of one physical historical card.
 */

import React, { useState, useEffect } from 'react';
import {
  Link2,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  FileText,
} from 'lucide-react';
import { HistoricalCardArchive } from './types';
import { archiveStorage } from './storage';
import { formatFileSize } from './utils';
import { ArenaModal } from '../components/ui/ArenaModal';
import { ArenaPanel } from '../components/ui/ArenaPanel';
import { ArenaButton } from '../components/ui/ArenaButton';
import { ArenaSelect } from '../components/ui/ArenaSelect';
import { ArenaStatusBadge } from '../components/ui/ArenaStatusBadge';

interface LinkScansModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLinkComplete: () => void;
  records: HistoricalCardArchive[];
}

/**
 * Evaluates whether an archive record is eligible as a FRONT candidate for manual linking.
 *
 * Rules:
 * - Must be classified as CARD_ARTWORK (photoshop templates and other assets are excluded).
 * - Must be single-sided (not already paired with a back scan).
 * - Must be explicitly classified FRONT (side !== 'UNKNOWN' and side !== 'BACK').
 */
export function isEligibleFrontScanRecord(r: HistoricalCardArchive): boolean {
  if (r.classification !== 'CARD_ARTWORK') return false;
  // Exclude two-sided / already paired records
  if (r.frontAsset && r.backAsset) return false;
  // Must have a front asset and no back asset
  if (!r.frontAsset || r.backAsset) return false;
  // Must be explicitly classified FRONT
  return r.frontAsset.side === 'FRONT';
}

/**
 * Evaluates whether an archive record is eligible as a BACK candidate for manual linking.
 *
 * Rules:
 * - Must be classified as CARD_ARTWORK (photoshop templates and other assets are excluded).
 * - Must be single-sided (not already paired with a front scan).
 * - Must be explicitly classified BACK (side !== 'UNKNOWN' and side !== 'FRONT').
 * - A FRONT record can NEVER appear as a BACK candidate.
 */
export function isEligibleBackScanRecord(r: HistoricalCardArchive): boolean {
  if (r.classification !== 'CARD_ARTWORK') return false;
  // Exclude two-sided / already paired records
  if (r.frontAsset && r.backAsset) return false;
  // If r.frontAsset exists with side FRONT, it is NEVER a back candidate!
  if (r.frontAsset && r.frontAsset.side === 'FRONT') return false;
  // Must be explicitly classified BACK
  if (r.backAsset) {
    return r.backAsset.side === 'BACK' && !r.frontAsset;
  }
  if (r.frontAsset) {
    return r.frontAsset.side === 'BACK' && !r.backAsset;
  }
  return false;
}

export const LinkScansModal: React.FC<LinkScansModalProps> = ({
  isOpen,
  onClose,
  onLinkComplete,
  records,
}) => {
  const [primaryId, setPrimaryId] = useState<string>('');
  const [secondaryId, setSecondaryId] = useState<string>('');
  const [isLinking, setIsLinking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [primaryThumb, setPrimaryThumb] = useState<string | null>(null);
  const [secondaryThumb, setSecondaryThumb] = useState<string | null>(null);

  // Eligible single-sided records for FRONT scan: CARD_ARTWORK only, not paired, explicitly FRONT
  const eligibleFrontRecords = records.filter(isEligibleFrontScanRecord);

  // Eligible single-sided records for BACK scan: CARD_ARTWORK only, not paired, explicitly BACK
  const eligibleBackRecords = records.filter(isEligibleBackScanRecord);

  // Clear stale selections when modal closes or selected records disappear
  useEffect(() => {
    if (!isOpen) {
      setPrimaryId('');
      setSecondaryId('');
      setError(null);
      return;
    }
    if (primaryId && !records.some(r => r.archiveId === primaryId)) {
      setPrimaryId('');
    }
    if (secondaryId && !records.some(r => r.archiveId === secondaryId)) {
      setSecondaryId('');
    }
  }, [isOpen, records, primaryId, secondaryId]);

  // Load preview thumbnails when selection changes
  useEffect(() => {
    let cancelled = false;
    let pUrl: string | null = null;
    let sUrl: string | null = null;

    const loadThumbs = async () => {
      if (primaryId) {
        const blob = await archiveStorage.getArchiveThumbnailForSide(primaryId, 'FRONT') ||
                     await archiveStorage.getArchiveBinaryForSide(primaryId, 'FRONT');
        if (cancelled) return;
        if (blob && blob.type.startsWith('image/')) {
          pUrl = URL.createObjectURL(blob);
          if (cancelled) {
            URL.revokeObjectURL(pUrl);
            pUrl = null;
            return;
          }
          setPrimaryThumb(pUrl);
        } else {
          setPrimaryThumb(null);
        }
      } else {
        setPrimaryThumb(null);
      }

      if (secondaryId) {
        const blob = await archiveStorage.getArchiveThumbnailForSide(secondaryId, 'BACK') ||
                     await archiveStorage.getArchiveThumbnailForSide(secondaryId, 'FRONT') ||
                     await archiveStorage.getArchiveBinaryForSide(secondaryId, 'BACK') ||
                     await archiveStorage.getArchiveBinaryForSide(secondaryId, 'FRONT');
        if (cancelled) return;
        if (blob && blob.type.startsWith('image/')) {
          sUrl = URL.createObjectURL(blob);
          if (cancelled) {
            URL.revokeObjectURL(sUrl);
            sUrl = null;
            return;
          }
          setSecondaryThumb(sUrl);
        } else {
          setSecondaryThumb(null);
        }
      } else {
        setSecondaryThumb(null);
      }
    };

    loadThumbs();

    return () => {
      cancelled = true;
      if (pUrl) URL.revokeObjectURL(pUrl);
      if (sUrl) URL.revokeObjectURL(sUrl);
    };
  }, [primaryId, secondaryId]);

  const selectedPrimary = records.find((r) => r.archiveId === primaryId);
  const selectedSecondary = records.find((r) => r.archiveId === secondaryId);

  const frontSelectOptions = eligibleFrontRecords
    .filter((r) => r.archiveId !== secondaryId)
    .map((r) => ({
      value: r.archiveId,
      label: `${r.originalFileName} (${r.originalCreationYear || 'Undated'})`,
    }));

  const backSelectOptions = eligibleBackRecords
    .filter((r) => r.archiveId !== primaryId)
    .map((r) => ({
      value: r.archiveId,
      label: `${r.originalFileName} (${r.originalCreationYear || 'Undated'})`,
    }));

  const handleExecuteLink = async () => {
    if (!primaryId || !secondaryId) {
      setError('Please select both a front scan and a back scan.');
      return;
    }
    if (primaryId === secondaryId) {
      setError('A card cannot be linked to itself.');
      return;
    }

    const frontCandidate = records.find((r) => r.archiveId === primaryId);
    if (!frontCandidate || !isEligibleFrontScanRecord(frontCandidate)) {
      setError('The selected front scan is ineligible or not classified as FRONT.');
      return;
    }

    const backCandidate = records.find((r) => r.archiveId === secondaryId);
    if (!backCandidate || !isEligibleBackScanRecord(backCandidate)) {
      setError('The selected back scan is ineligible or not classified as BACK.');
      return;
    }

    setIsLinking(true);
    setError(null);

    try {
      await archiveStorage.linkExistingArchiveRecords(primaryId, secondaryId, 'FRONT', 'BACK');
      setIsLinking(false);
      onLinkComplete();
      onClose();
    } catch (err: any) {
      setIsLinking(false);
      setError(err?.message || 'Linking failed');
    }
  };

  return (
    <ArenaModal
      isOpen={isOpen}
      onClose={onClose}
      closeOnBackdropClick={!isLinking}
      closeOnEscape={!isLinking}
      size="lg"
      title="Link Existing Front & Back Scans"
      description="Combine two independent single-sided scans into one physical card. Fully reversible at any time."
      icon={<Link2 className="w-4 h-4" aria-hidden="true" />}
      footer={
        <div className="w-full flex items-center justify-between gap-3">
          <ArenaButton
            variant="utility"
            size="md"
            onClick={onClose}
            disabled={isLinking}
          >
            Cancel
          </ArenaButton>

          <ArenaButton
            variant="primary"
            size="md"
            onClick={handleExecuteLink}
            disabled={!primaryId || !secondaryId || isLinking}
            loading={isLinking}
            leftIcon={
              isLinking ? (
                <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Link2 className="w-4 h-4" aria-hidden="true" />
              )
            }
          >
            {isLinking ? 'Linking Scans...' : 'Link as One Physical Card'}
          </ArenaButton>
        </div>
      }
    >
      <div className="space-y-5">
        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-lg border text-xs flex items-center gap-2"
            style={{
              backgroundColor: 'var(--bw-crimson-deep)',
              borderColor: 'var(--bw-border-crimson)',
              color: 'var(--bw-crimson-bright)',
            }}
          >
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Selectors Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Primary (Front) Selector */}
          <ArenaPanel variant="iron" padding="sm" selected={Boolean(selectedPrimary)}>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <ArenaStatusBadge status="cobalt" showDot>
                  Front Scan · Primary
                </ArenaStatusBadge>
                <span className="bw-font-mono text-[10px]" style={{ color: 'var(--bw-text-muted)' }}>
                  {eligibleFrontRecords.length} eligible
                </span>
              </div>

              <ArenaSelect
                size="sm"
                label="1. Select Front Scan (Primary)"
                aria-label="Select Front Scan (Primary)"
                placeholder="-- Choose Front Scan --"
                value={primaryId}
                disabled={isLinking}
                onChange={(val) => {
                  setError(null);
                  setPrimaryId(val);
                }}
                options={frontSelectOptions}
              />

              {/* Preview Box */}
              <div
                className="h-44 rounded-lg border flex items-center justify-center overflow-hidden p-2"
                style={{
                  backgroundColor: 'var(--bw-surface-obsidian)',
                  borderColor: 'var(--bw-border-iron)',
                }}
              >
                {primaryThumb ? (
                  <img src={primaryThumb} alt="Front preview" className="w-full h-full object-contain" />
                ) : selectedPrimary ? (
                  <div className="text-center p-3" style={{ color: 'var(--bw-text-secondary)' }}>
                    <FileText className="w-8 h-8 mx-auto mb-1" style={{ color: 'var(--bw-text-muted)' }} aria-hidden="true" />
                    <span className="text-xs font-bold block truncate">{selectedPrimary.originalFileName}</span>
                    <span className="bw-font-mono text-[10px]" style={{ color: 'var(--bw-text-muted)' }}>
                      {formatFileSize(selectedPrimary.originalFileSize)}
                    </span>
                  </div>
                ) : (
                  <span className="text-xs italic" style={{ color: 'var(--bw-text-muted)' }}>
                    {eligibleFrontRecords.length === 0
                      ? 'No eligible front scans available'
                      : 'No Front scan selected'}
                  </span>
                )}
              </div>
            </div>
          </ArenaPanel>

          {/* Secondary (Back) Selector */}
          <ArenaPanel variant="iron" padding="sm" selected={Boolean(selectedSecondary)}>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <ArenaStatusBadge status="neutral" showDot>
                  Back Scan · Secondary
                </ArenaStatusBadge>
                <span className="bw-font-mono text-[10px]" style={{ color: 'var(--bw-text-muted)' }}>
                  {eligibleBackRecords.length} eligible
                </span>
              </div>

              <ArenaSelect
                size="sm"
                label="2. Select Back Scan (Secondary)"
                aria-label="Select Back Scan (Secondary)"
                placeholder="-- Choose Back Scan --"
                value={secondaryId}
                disabled={isLinking}
                onChange={(val) => {
                  setError(null);
                  setSecondaryId(val);
                }}
                options={backSelectOptions}
              />

              {/* Preview Box */}
              <div
                className="h-44 rounded-lg border flex items-center justify-center overflow-hidden p-2"
                style={{
                  backgroundColor: 'var(--bw-surface-obsidian)',
                  borderColor: 'var(--bw-border-iron)',
                }}
              >
                {secondaryThumb ? (
                  <img src={secondaryThumb} alt="Back preview" className="w-full h-full object-contain" />
                ) : selectedSecondary ? (
                  <div className="text-center p-3" style={{ color: 'var(--bw-text-secondary)' }}>
                    <FileText className="w-8 h-8 mx-auto mb-1" style={{ color: 'var(--bw-text-muted)' }} aria-hidden="true" />
                    <span className="text-xs font-bold block truncate">{selectedSecondary.originalFileName}</span>
                    <span className="bw-font-mono text-[10px]" style={{ color: 'var(--bw-text-muted)' }}>
                      {formatFileSize(selectedSecondary.originalFileSize)}
                    </span>
                  </div>
                ) : (
                  <span className="text-xs italic" style={{ color: 'var(--bw-text-muted)' }}>
                    {eligibleBackRecords.length === 0
                      ? 'No eligible back scans available'
                      : 'No Back scan selected'}
                  </span>
                )}
              </div>
            </div>
          </ArenaPanel>
        </div>

        {/* Atomic Safety Notice */}
        <ArenaPanel variant="elevated" padding="sm">
          <div className="flex items-start gap-3 text-xs" style={{ color: 'var(--bw-text-secondary)' }}>
            <ShieldCheck
              className="w-5 h-5 shrink-0 mt-0.5"
              style={{ color: 'var(--bw-emerald-bright)' }}
              aria-hidden="true"
            />
            <p className="leading-relaxed">
              <strong style={{ color: 'var(--bw-text-primary)' }}>Atomic Data Integrity:</strong> The back scan&apos;s original binary is re-keyed to a unique asset UUID and safely preserved. Any playable variations pointing to the secondary scan will automatically be re-linked to the combined physical card.
            </p>
          </div>
        </ArenaPanel>
      </div>
    </ArenaModal>
  );
};
