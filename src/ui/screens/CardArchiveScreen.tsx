/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Milestone 4 — Physical Card Archive, Google Drive Integration & Import Centre
 * 
 * Production-grade collectible card archive management:
 * - Real persistent IndexedDB storage for physical scans & Photoshop templates.
 * - Comprehensive filtering by Year, Classification, Source, and Linked variations.
 * - Tabbed views: "All Archive Scans", "Playable Card Variations", "Photoshop Templates (.psd)".
 * - Direct asset downloads, detailed inspection, and export/restore backup.
 * - Zero modification of original files.
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Archive,
  Upload,
  HardDrive,
  Search,
  Layers,
  FileCode,
  AlertCircle,
  RefreshCw,
  FolderDown,
  FolderUp,
  Database,
  Link2,
  X,
  Activity,
  Radio,
} from 'lucide-react';
import {
  HistoricalCardArchive,
  PlayableCardDefinition,
  ArchiveClassification,
  ArchiveFilterOptions,
  StorageStatus,
  ENABLE_GOOGLE_DRIVE,
} from '../archive/types';
import { archiveStorage } from '../archive/storage';
import { ensureExistingPlaceholderLoreMigrated } from '../archive/defaultLorePhrases';
import { formatFileSize } from '../archive/utils';
import {
  getCardArchiveSideStatus,
  isSupervisorCard,
  isUniqueCard,
  normalizeCardRarity,
} from '../archive/cardAccessors';
import { ImportModal } from '../archive/ImportModal';
import { ArchiveCardDetailModal } from '../archive/ArchiveCardDetailModal';
import { CreatePlayableCardModal } from '../archive/CreatePlayableCardModal';
import { GoogleDriveSetupModal } from '../archive/GoogleDriveSetupModal';
import { LinkScansModal } from '../archive/LinkScansModal';
import { CardView } from '../components/CardView';
import { GameViewCard } from '../types';
import { ArenaPageShell } from '../components/ui/ArenaPageShell';
import { ArenaPanel } from '../components/ui/ArenaPanel';
import { ArenaButton } from '../components/ui/ArenaButton';
import { ArenaStatusBadge } from '../components/ui/ArenaStatusBadge';
import { ArenaInput } from '../components/ui/ArenaInput';
import { ArenaSelect } from '../components/ui/ArenaSelect';
import { ArenaTabs } from '../components/ui/ArenaFilterGroup';
import { ArenaToast } from '../components/ui/ArenaToast';
import { PlayerTelemetryPanel } from '../components/archive/PlayerTelemetryPanel';
import { LiveCardsPublisherPanel } from '../components/archive/LiveCardsPublisherPanel';

export interface CardArchiveScreenProps {
  adminAccessCode?: string;
}

export const CardArchiveScreen: React.FC<CardArchiveScreenProps> = ({ adminAccessCode }) => {
  const [records, setRecords] = useState<HistoricalCardArchive[]>([]);
  const [playableCards, setPlayableCards] = useState<PlayableCardDefinition[]>([]);
  const [thumbnails, setThumbnails] = useState<Map<string, string>>(new Map());
  const [storageUsage, setStorageUsage] = useState({ totalBytes: 0, recordCount: 0, binaryCount: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [storageStatus, setStorageStatus] = useState<StorageStatus>({
    isStorageReady: true,
    isBrowserStoragePersisted: false,
    isPersistent: true,
    storageEngine: 'INDEXED_DB',
    error: null,
  });

  // Tab & Filter states
  const [activeTab, setActiveTab] = useState<'ALL_SCANS' | 'PLAYABLE_CARDS' | 'PSD_TEMPLATES' | 'PLAYER_TELEMETRY' | 'LIVE_DROPS'>('ALL_SCANS');
  const [filters, setFilters] = useState<ArchiveFilterOptions>({
    searchQuery: '',
    year: 'ALL',
    classification: 'ALL',
    sourceProvider: 'ALL',
    hasPlayableVariation: 'ALL',
    side: 'ALL',
    sortBy: 'YEAR_DESC',
  });

  // Modals state
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [driveSetupOpen, setDriveSetupOpen] = useState(false);
  const [linkScansModalOpen, setLinkScansModalOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<HistoricalCardArchive | null>(null);
  const [createPlayableRecord, setCreatePlayableRecord] = useState<HistoricalCardArchive | null>(null);
  const [editingPlayableCard, setEditingPlayableCard] = useState<PlayableCardDefinition | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const backupInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (msg: string) => {
    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
    }
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3500);
  };

  // Load all archive records and playable definitions from IndexedDB
  const refreshArchive = async () => {
    setIsLoading(true);
    try {
      await archiveStorage.init();
      await ensureExistingPlaceholderLoreMigrated();
      setStorageStatus(archiveStorage.getStorageStatus());
      const allRecords = await archiveStorage.getAllArchiveRecords();
      const allPlayable = await archiveStorage.getAllPlayableCards();
      const usage = await archiveStorage.getStorageUsage();
      if (!mountedRef.current) return;

      setRecords(allRecords);
      setPlayableCards(allPlayable);
      setStorageUsage(usage);

      // Load thumbnails into object URLs
      const newThumbs = new Map<string, string>();
      for (const rec of allRecords) {
        if (!mountedRef.current) {
          newThumbs.forEach((url) => URL.revokeObjectURL(url));
          return;
        }
        if (rec.classification === 'CARD_ARTWORK') {
          const thumbBlob = await archiveStorage.getArchiveThumbnail(rec.archiveId);
          if (thumbBlob) {
            newThumbs.set(rec.archiveId, URL.createObjectURL(thumbBlob));
          } else {
            // Fallback to binary directly
            const binBlob = await archiveStorage.getArchiveBinary(rec.archiveId);
            if (binBlob && binBlob.type.startsWith('image/')) {
              newThumbs.set(rec.archiveId, URL.createObjectURL(binBlob));
            }
          }
        }
      }
      if (!mountedRef.current) {
        newThumbs.forEach((url) => URL.revokeObjectURL(url));
        return;
      }
      setThumbnails(newThumbs);
    } catch (err) {
      console.error('Failed to load archive from IndexedDB:', err);
    } finally {
      if (mountedRef.current) {
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    refreshArchive();
  }, []);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      thumbnails.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [thumbnails]);

  // Seed fictional sample cards strictly for development/interface testing
  const handleSeedSampleArchives = async () => {
    if (!storageStatus.isStorageReady) {
      alert(`Persistent storage unavailable:\n${storageStatus.error || 'IndexedDB is blocked in this session.'}`);
      return;
    }

    setIsLoading(true);
    showToast('Loading 5 fictional demo cards for interface testing...');

    const samples: { name: string; type: string; year: number; classif: ArchiveClassification; notes: string }[] = [
      {
        name: '2018_Sarah_Cable_Physical_Scan.png',
        type: 'image/png',
        year: 2018,
        classif: 'CARD_ARTWORK',
        notes: '[DEMO DATA] Fictional test scan for UI development.',
      },
      {
        name: '2021_Broadcast_Rig_Pencil_Mockup.jpg',
        type: 'image/jpeg',
        year: 2021,
        classif: 'CARD_ARTWORK',
        notes: '[DEMO DATA] Fictional concept sketch for UI development.',
      },
      {
        name: '2022_Dave_Maestro_Master_Template.psd',
        type: 'image/vnd.adobe.photoshop',
        year: 2022,
        classif: 'PHOTOSHOP_TEMPLATE',
        notes: '[DEMO DATA] Fictional Photoshop template for UI development.',
      },
      {
        name: '2022_Gaffer_Tape_First_Printing.jpg',
        type: 'image/jpeg',
        year: 2022,
        classif: 'CARD_ARTWORK',
        notes: '[DEMO DATA] Fictional photograph for UI development.',
      },
      {
        name: '2023_Bulb_Disaster_Original_Scan.webp',
        type: 'image/webp',
        year: 2023,
        classif: 'CARD_ARTWORK',
        notes: '[DEMO DATA] Fictional halogen scan for UI development.',
      },
    ];

    try {
      for (const sample of samples) {
        const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="420" viewBox="0 0 300 420">
        <rect width="300" height="420" fill="#0f172a" />
        <rect x="15" y="15" width="270" height="390" fill="#1e293b" stroke="#f59e0b" stroke-width="2" rx="16" />
        <text x="150" y="70" font-family="sans-serif" font-size="14" font-weight="bold" fill="#f59e0b" text-anchor="middle">BOOKING WARS</text>
        <text x="150" y="95" font-family="sans-serif" font-size="10" fill="#f87171" font-weight="bold" text-anchor="middle">[DEMO SAMPLE DATA]</text>
        <rect x="35" y="120" width="230" height="180" fill="#0284c7" opacity="0.3" rx="8" />
        <text x="150" y="215" font-family="monospace" font-size="14" font-weight="bold" fill="#ffffff" text-anchor="middle">${sample.year} DEMO</text>
        <text x="150" y="340" font-family="sans-serif" font-size="11" fill="#e2e8f0" text-anchor="middle">${sample.name.slice(0, 26)}</text>
        <text x="150" y="365" font-family="sans-serif" font-size="9" fill="#94a3b8" text-anchor="middle">Fictional Development Sample</text>
      </svg>`;

        const blob = new Blob([svgContent], { type: sample.type });
        const checksum = `seed-${sample.year}-${sample.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
        const archiveId = `arc-${sample.year}-${sample.name.toLowerCase().slice(0, 16)}-${checksum.slice(0, 16)}`;

        await archiveStorage.saveArchiveRecord({
          archiveId,
          originalFileName: sample.name,
          originalFileType: sample.type,
          originalFileSize: blob.size || 14820,
          originalFileChecksum: checksum,
          originalCreationYear: sample.year,
          sourceProvider: 'LOCAL_UPLOAD',
          sourceFolderPath: 'Demo Development Data',
          sourceDriveFileId: null,
          importedAt: new Date().toISOString(),
          classification: sample.classif,
          userNotes: sample.notes,
          isDemoData: true,
          derivedThumbnailId: null,
        }, blob, null);
      }

      await refreshArchive();
    } catch (err) {
      console.error('Failed to seed sample archive cards:', err);
      showToast('Failed to load fictional demo cards.');
    } finally {
      if (mountedRef.current) {
        setIsLoading(false);
      }
    }
  };

  // Export full archive backup JSON bundle
  const handleExportBackup = async () => {
    if (!storageStatus.isStorageReady) {
      alert(`Cannot export archive:\n${storageStatus.error || 'IndexedDB is unavailable.'}`);
      return;
    }
    try {
      showToast('Exporting archive backup...');
      const bundle = await archiveStorage.exportArchiveBundle();
      const json = JSON.stringify(bundle, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `booking-wars-archive-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      // Defer object URL revocation so large archive JSON downloads finish before the blob URL is invalidated
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      showToast('Archive backup exported successfully!');
    } catch (err: any) {
      alert(`Export error: ${err.message}`);
    }
  };

  // Restore archive backup JSON bundle
  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      showToast('Restoring archive backup...');
      const text = await file.text();
      const bundle = JSON.parse(text);
      if (!bundle.records || !Array.isArray(bundle.records)) {
        throw new Error('Invalid archive backup format.');
      }

      const result = await archiveStorage.importArchiveBundle(bundle);
      await refreshArchive();
      showToast(`Restored ${result.importedCount} items (${result.skippedDuplicates} duplicate records skipped).`);
    } catch (err: any) {
      alert(`Restore failed: ${err.message}`);
    } finally {
      if (backupInputRef.current) backupInputRef.current.value = '';
    }
  };

  // Available unique years in records
  const availableYears = Array.from(
    new Set(records.map(r => r.originalCreationYear).filter((y): y is number => Boolean(y)))
  ).sort((a, b) => b - a);

  // Filtered Archive Records
  const filteredRecords = records.filter((rec) => {
    // Tab filter
    if (activeTab === 'PSD_TEMPLATES' && rec.classification !== 'PHOTOSHOP_TEMPLATE') return false;
    if (activeTab === 'ALL_SCANS' && rec.classification === 'PHOTOSHOP_TEMPLATE') return false;

    // Search query
    if (filters.searchQuery.trim() !== '') {
      const q = filters.searchQuery.toLowerCase();
      const match = 
        rec.originalFileName.toLowerCase().includes(q) ||
        (rec.userNotes && rec.userNotes.toLowerCase().includes(q)) ||
        rec.archiveId.toLowerCase().includes(q);
      if (!match) return false;
    }

    // Year filter
    if (filters.year !== 'ALL' && rec.originalCreationYear !== filters.year) return false;

    // Classification filter
    if (filters.classification !== 'ALL' && rec.classification !== filters.classification) return false;

    // Source filter
    if (filters.sourceProvider !== 'ALL' && rec.sourceProvider !== filters.sourceProvider) return false;

    // Has playable variations filter
    if (filters.hasPlayableVariation !== 'ALL') {
      const hasVariation = playableCards.some(p => p.archiveId === rec.archiveId);
      if (filters.hasPlayableVariation && !hasVariation) return false;
      if (!filters.hasPlayableVariation && hasVariation) return false;
    }

    // Side filter
    if (filters.side && filters.side !== 'ALL') {
      const status = getCardArchiveSideStatus(rec);
      if (status !== filters.side) return false;
    }

    return true;
  }).sort((a, b) => {
    switch (filters.sortBy) {
      case 'NAME': return a.originalFileName.localeCompare(b.originalFileName);
      case 'YEAR_ASC': return (a.originalCreationYear || 0) - (b.originalCreationYear || 0);
      case 'YEAR_DESC': return (b.originalCreationYear || 0) - (a.originalCreationYear || 0);
      case 'SIZE_DESC': return b.originalFileSize - a.originalFileSize;
      case 'IMPORT_DATE_DESC':
      default:
        return new Date(b.importedAt).getTime() - new Date(a.importedAt).getTime();
    }
  });

  // Filtered Playable Cards (Tab 2)
  const filteredPlayableCards = playableCards.filter((card) => {
    if (filters.searchQuery.trim() !== '') {
      const q = filters.searchQuery.toLowerCase();
      return card.displayName.toLowerCase().includes(q) || card.variationName.toLowerCase().includes(q);
    }
    return true;
  });

  // Statistics derived directly from real stored records
  const totalScans = records.filter(r => r.classification === 'CARD_ARTWORK').length;
  const totalPsds = records.filter(r => r.classification === 'PHOTOSHOP_TEMPLATE').length;
  const totalPlayable = playableCards.length;

  const yearOptions = [
    { value: 'ALL', label: 'All Years' },
    ...availableYears.map((y) => ({ value: String(y), label: String(y) })),
  ];

  const sourceOptions = [
    { value: 'ALL', label: 'All Sources' },
    { value: 'LOCAL_UPLOAD', label: 'Local Upload' },
    ...(ENABLE_GOOGLE_DRIVE ? [{ value: 'GOOGLE_DRIVE', label: 'Google Drive' }] : []),
  ];

  const sideOptions = [
    { value: 'ALL', label: 'All Card Sides' },
    { value: 'PAIRED', label: '2-Sided Paired Cards' },
    { value: 'FRONT_ONLY', label: 'Front Only' },
    { value: 'BACK_ONLY', label: 'Back Only' },
    { value: 'SIDE_UNKNOWN', label: 'Side Unknown' },
  ];

  const sortOptions = [
    { value: 'YEAR_DESC', label: 'Year (Newest First)' },
    { value: 'YEAR_ASC', label: 'Year (Oldest First)' },
    { value: 'NAME', label: 'Filename (A-Z)' },
    { value: 'IMPORT_DATE_DESC', label: 'Recently Imported' },
    { value: 'SIZE_DESC', label: 'Largest File Size' },
  ];

  const archiveTabs = [
    {
      value: 'ALL_SCANS' as const,
      label: 'Historical Card Scans',
      count: totalScans,
      icon: <Archive className="w-4 h-4" aria-hidden="true" />,
      controls: 'archive-panel-scans',
    },
    {
      value: 'PLAYABLE_CARDS' as const,
      label: 'Digital Playable Variations',
      count: totalPlayable,
      icon: <Layers className="w-4 h-4" aria-hidden="true" />,
      controls: 'archive-panel-playable',
    },
    {
      value: 'PSD_TEMPLATES' as const,
      label: 'Photoshop Templates',
      count: totalPsds,
      icon: <FileCode className="w-4 h-4" aria-hidden="true" />,
      controls: 'archive-panel-psd',
    },
    {
      value: 'PLAYER_TELEMETRY' as const,
      label: 'Player Data & Telemetry',
      icon: <Activity className="w-4 h-4" aria-hidden="true" />,
      controls: 'archive-panel-telemetry',
    },
    {
      value: 'LIVE_DROPS' as const,
      label: 'Live Drops & Packs',
      icon: <Radio className="w-4 h-4" aria-hidden="true" />,
      controls: 'archive-panel-live-drops',
    },
  ];

  return (
    <ArenaPageShell
      eyebrow="Grand Booking Arena · Records Repository"
      title="Physical Card Archive & Import Centre"
      subtitle="Permanent preservation of physical card scans (2018–2023) and Photoshop templates with stable IDs."
      maxWidth="2xl"
      density="comfortable"
      className="relative min-h-full pb-24 select-none"
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <ArenaButton
            variant="primary"
            size="sm"
            onClick={() => setImportModalOpen(true)}
            leftIcon={<Upload className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            Import Cards
          </ArenaButton>

          <ArenaButton
            variant="secondary"
            size="sm"
            onClick={() => setLinkScansModalOpen(true)}
            title="Manually link two existing archive scans as Front and Back"
            leftIcon={<Link2 className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            Link Scans
          </ArenaButton>

          {ENABLE_GOOGLE_DRIVE && (
            <ArenaButton
              variant="utility"
              size="sm"
              onClick={() => setDriveSetupOpen(true)}
              leftIcon={<HardDrive className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Google Drive
            </ArenaButton>
          )}

          <ArenaButton
            variant="utility"
            size="sm"
            onClick={handleExportBackup}
            title="Download JSON backup archive"
            aria-label="Download JSON backup archive"
            className="px-2.5"
          >
            <FolderDown className="w-4 h-4" aria-hidden="true" />
          </ArenaButton>

          <ArenaButton
            variant="utility"
            size="sm"
            onClick={() => backupInputRef.current?.click()}
            title="Restore from JSON backup archive"
            aria-label="Restore from JSON backup archive"
            className="px-2.5"
          >
            <FolderUp className="w-4 h-4" aria-hidden="true" />
          </ArenaButton>
          <input
            ref={backupInputRef}
            type="file"
            accept=".json"
            onChange={handleRestoreBackup}
            className="hidden"
          />
        </div>
      }
    >
      {/* Toast alert */}
      {toastMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 w-full max-w-md pointer-events-none flex justify-center">
          <ArenaToast
            variant="warning"
            title={toastMessage}
            onDismiss={() => setToastMessage(null)}
            className="pointer-events-auto"
          />
        </div>
      )}

      <div className="space-y-6">
        {/* Persistent Storage Health Banner */}
        {!storageStatus.isStorageReady && storageStatus.migrationStatus !== 'FAILED' && (
          <ArenaPanel
            variant="iron"
            padding="md"
            role="alert"
            style={{
              backgroundColor: 'var(--bw-crimson-deep)',
              borderColor: 'var(--bw-border-crimson)',
            }}
          >
            <div className="flex items-start gap-3 text-xs">
              <AlertCircle
                className="w-5 h-5 shrink-0 mt-0.5"
                style={{ color: 'var(--bw-crimson-bright)' }}
                aria-hidden="true"
              />
              <div>
                <div className="font-bold" style={{ color: 'var(--bw-text-primary)' }}>
                  Persistent Browser Storage (IndexedDB) Unavailable
                </div>
                <div className="text-[11px] mt-0.5 leading-relaxed" style={{ color: 'var(--bw-crimson-bright)' }}>
                  {storageStatus.error || 'IndexedDB is blocked or disabled in this browser session (e.g. private window or permissions).'} Card scans cannot be saved permanently until browser storage permissions are permitted.
                </div>
              </div>
            </div>
          </ArenaPanel>
        )}

        {/* Standard Browser Storage Eviction Protection Reminder Banner */}
        {storageStatus.isStorageReady && !storageStatus.isBrowserStoragePersisted && (
          <ArenaPanel
            variant="iron"
            padding="sm"
            style={{ borderColor: 'var(--bw-border-brass)' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-start sm:items-center gap-2.5">
                <span
                  className="w-2 h-2 rounded-full shrink-0 mt-1 sm:mt-0"
                  style={{ backgroundColor: 'var(--bw-brass-bright)' }}
                  aria-hidden="true"
                />
                <span style={{ color: 'var(--bw-text-secondary)' }}>
                  <strong style={{ color: 'var(--bw-brass-bright)' }}>Standard Browser Storage Active:</strong>{' '}
                  IndexedDB is operational, but persistent eviction protection has not been granted by your browser. Storage may be evicted under low disk space. Download regular backup archives (.json) to protect your collection.
                </span>
              </div>
              <ArenaButton
                variant="utility"
                size="sm"
                onClick={handleExportBackup}
                className="shrink-0"
              >
                Export Backup
              </ArenaButton>
            </div>
          </ArenaPanel>
        )}

        {/* Card Archive Migration Failure Banner */}
        {storageStatus.migrationStatus === 'FAILED' && (
          <ArenaPanel
            variant="iron"
            padding="md"
            role="alert"
            style={{
              backgroundColor: 'rgba(122, 87, 31, 0.22)',
              borderColor: 'var(--bw-border-brass-strong)',
            }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-start gap-3">
                <AlertCircle
                  className="w-5 h-5 shrink-0 mt-0.5"
                  style={{ color: 'var(--bw-brass-bright)' }}
                  aria-hidden="true"
                />
                <div>
                  <div className="font-bold" style={{ color: 'var(--bw-text-primary)' }}>
                    Card Archive Migration Interrupted
                  </div>
                  <div className="text-[11px] mt-0.5 leading-relaxed" style={{ color: 'var(--bw-brass-bright)' }}>
                    {storageStatus.migrationError || storageStatus.error || 'A background schema migration was interrupted.'} Storage operations are safely paused to protect archive integrity.
                  </div>
                </div>
              </div>
              <ArenaButton
                variant="primary"
                size="sm"
                onClick={async () => {
                  try {
                    showToast('Retrying archive migration...');
                    await archiveStorage.retryMigration();
                    await refreshArchive();
                    showToast('Archive migration completed successfully!');
                  } catch (err: any) {
                    alert(`Migration retry failed: ${err?.message || err}`);
                  }
                }}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
                className="shrink-0"
              >
                Retry Migration
              </ArenaButton>
            </div>
          </ArenaPanel>
        )}

        {/* Live Storage & Collection Telemetry Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <ArenaPanel variant="elevated" padding="sm">
            <div className="flex items-center gap-3">
              <div
                className="p-2 rounded-lg border shrink-0"
                style={{
                  backgroundColor: 'rgba(185, 139, 58, 0.16)',
                  borderColor: 'var(--bw-border-brass)',
                  color: 'var(--bw-brass-bright)',
                }}
                aria-hidden="true"
              >
                <Archive className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div
                  className="text-[10px] uppercase font-bold tracking-[0.08em]"
                  style={{ color: 'var(--bw-text-muted)' }}
                >
                  Historical Scans
                </div>
                <div
                  className="bw-font-mono text-xl font-black"
                  style={{ color: 'var(--bw-text-primary)' }}
                >
                  {totalScans}
                </div>
              </div>
            </div>
          </ArenaPanel>

          <ArenaPanel variant="elevated" padding="sm">
            <div className="flex items-center gap-3">
              <div
                className="p-2 rounded-lg border shrink-0"
                style={{
                  backgroundColor: 'var(--bw-cobalt-deep)',
                  borderColor: 'rgba(96, 165, 250, 0.45)',
                  color: 'var(--bw-cobalt-bright)',
                }}
                aria-hidden="true"
              >
                <FileCode className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div
                  className="text-[10px] uppercase font-bold tracking-[0.08em]"
                  style={{ color: 'var(--bw-text-muted)' }}
                >
                  PSD Templates
                </div>
                <div
                  className="bw-font-mono text-xl font-black"
                  style={{ color: 'var(--bw-cobalt-bright)' }}
                >
                  {totalPsds}
                </div>
              </div>
            </div>
          </ArenaPanel>

          <ArenaPanel variant="elevated" padding="sm">
            <div className="flex items-center gap-3">
              <div
                className="p-2 rounded-lg border shrink-0"
                style={{
                  backgroundColor: 'var(--bw-emerald-deep)',
                  borderColor: 'rgba(110, 231, 183, 0.45)',
                  color: 'var(--bw-emerald-bright)',
                }}
                aria-hidden="true"
              >
                <Layers className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div
                  className="text-[10px] uppercase font-bold tracking-[0.08em]"
                  style={{ color: 'var(--bw-text-muted)' }}
                >
                  Playable Variations
                </div>
                <div
                  className="bw-font-mono text-xl font-black"
                  style={{ color: 'var(--bw-emerald-bright)' }}
                >
                  {totalPlayable}
                </div>
              </div>
            </div>
          </ArenaPanel>

          <ArenaPanel variant="elevated" padding="sm">
            <div className="flex items-center gap-3">
              <div
                className="p-2 rounded-lg border shrink-0"
                style={{
                  backgroundColor: 'rgba(185, 139, 58, 0.14)',
                  borderColor: 'var(--bw-border-brass)',
                  color: 'var(--bw-brass-bright)',
                }}
                aria-hidden="true"
              >
                <Database className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div
                  className="text-[10px] uppercase font-bold tracking-[0.08em]"
                  style={{ color: 'var(--bw-text-muted)' }}
                >
                  IndexedDB Footprint
                </div>
                <div
                  className="bw-font-mono text-xl font-black truncate"
                  style={{ color: 'var(--bw-brass-bright)' }}
                >
                  {formatFileSize(storageUsage.totalBytes)}
                </div>
              </div>
            </div>
          </ArenaPanel>
        </div>

        {/* Tab Navigation */}
        <ArenaTabs
          ariaLabel="Archive sections"
          activeTab={activeTab}
          onChange={(tab) => setActiveTab(tab)}
          tabs={archiveTabs}
        />

        {/* Search & Filter Bar */}
        {activeTab !== 'PLAYER_TELEMETRY' && activeTab !== 'LIVE_DROPS' && (
          <ArenaPanel variant="iron" padding="sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="w-full lg:max-w-md">
              <ArenaInput
                type="text"
                size="sm"
                aria-label="Search archive records"
                placeholder="Search archive by filename, notes, or stable ID..."
                value={filters.searchQuery}
                onChange={(val) => setFilters((f) => ({ ...f, searchQuery: val }))}
                leadingContent={<Search className="w-3.5 h-3.5" aria-hidden="true" />}
                trailingContent={
                  filters.searchQuery.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setFilters((f) => ({ ...f, searchQuery: '' }))}
                      aria-label="Clear archive search"
                      className="p-0.5 rounded transition-colors duration-150 motion-reduce:transition-none hover:text-[var(--bw-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bw-focus-ring)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  ) : undefined
                }
              />
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
              <div className="sm:w-32">
                <ArenaSelect
                  size="sm"
                  aria-label="Filter by year"
                  value={String(filters.year)}
                  onChange={(val) =>
                    setFilters((f) => ({
                      ...f,
                      year: val === 'ALL' ? 'ALL' : parseInt(val, 10),
                    }))
                  }
                  options={yearOptions}
                />
              </div>

              <div className="sm:w-36">
                <ArenaSelect
                  size="sm"
                  aria-label="Filter by source provider"
                  value={filters.sourceProvider}
                  onChange={(val) =>
                    setFilters((f) => ({ ...f, sourceProvider: val as any }))
                  }
                  options={sourceOptions}
                />
              </div>

              <div className="sm:w-44">
                <ArenaSelect
                  size="sm"
                  aria-label="Filter by card side"
                  value={filters.side ?? 'ALL'}
                  onChange={(val) => setFilters((f) => ({ ...f, side: val as any }))}
                  options={sideOptions}
                />
              </div>

              <div className="sm:w-44">
                <ArenaSelect
                  size="sm"
                  aria-label="Sort archive records"
                  value={filters.sortBy}
                  onChange={(val) => setFilters((f) => ({ ...f, sortBy: val as any }))}
                  options={sortOptions}
                />
              </div>
            </div>
          </div>
        </ArenaPanel>
        )}

        {/* Empty Archive State */}
        {activeTab !== 'PLAYER_TELEMETRY' && activeTab !== 'LIVE_DROPS' && records.length === 0 && !isLoading && (
          <ArenaPanel variant="elevated" padding="lg" className="text-center py-10 space-y-4">
            <div
              className="w-14 h-14 rounded-xl border flex items-center justify-center mx-auto"
              style={{
                backgroundColor: 'rgba(185, 139, 58, 0.16)',
                borderColor: 'var(--bw-border-brass)',
                color: 'var(--bw-brass-bright)',
              }}
              aria-hidden="true"
            >
              <Archive className="w-7 h-7" />
            </div>
            <div>
              <h2
                className="bw-font-display text-lg font-bold uppercase tracking-[0.06em]"
                style={{ color: 'var(--bw-text-primary)' }}
              >
                Your Physical Card Archive is Empty
              </h2>
              <p
                className="text-xs mt-1.5 max-w-md mx-auto leading-relaxed"
                style={{ color: 'var(--bw-text-secondary)' }}
              >
                {ENABLE_GOOGLE_DRIVE
                  ? 'Import your original scanned physical cards from your local computer (individual files or year-organized folders) or Google Drive.'
                  : 'Import your original scanned physical cards from your local computer (individual files or year-organized folders).'}
                {' '}Original files and Photoshop templates are cryptographically verified and stored unaltered in your local IndexedDB database.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <ArenaButton
                variant="primary"
                size="md"
                onClick={() => setImportModalOpen(true)}
                leftIcon={<Upload className="w-4 h-4" aria-hidden="true" />}
              >
                Import Physical Cards
              </ArenaButton>
              {ENABLE_GOOGLE_DRIVE && (
                <ArenaButton
                  variant="secondary"
                  size="md"
                  onClick={() => setDriveSetupOpen(true)}
                  leftIcon={<HardDrive className="w-4 h-4" aria-hidden="true" />}
                >
                  Google Drive Guide
                </ArenaButton>
              )}
            </div>

            {/* Clearly separated, explicit demo data tool */}
            <div
              className="pt-4 border-t mt-4"
              style={{ borderColor: 'var(--bw-divider-subtle)' }}
            >
              <span
                className="bw-font-mono text-[10px] block mb-2 uppercase tracking-[0.1em]"
                style={{ color: 'var(--bw-text-muted)' }}
              >
                Development &amp; UI Preview Only
              </span>
              <ArenaButton
                variant="utility"
                size="sm"
                onClick={handleSeedSampleArchives}
                className="bw-font-mono"
              >
                🧪 Load 5 Fictional Demo Cards (For UI Evaluation Only)
              </ArenaButton>
            </div>
          </ArenaPanel>
        )}

        {/* TAB 1 & TAB 3: PHYSICAL SCANS & PSD TEMPLATES GRID */}
        {(activeTab === 'ALL_SCANS' || activeTab === 'PSD_TEMPLATES') && records.length > 0 && (
          <div
            id={activeTab === 'ALL_SCANS' ? 'archive-panel-scans' : 'archive-panel-psd'}
            role="tabpanel"
          >
            {filteredRecords.length === 0 ? (
              <ArenaPanel variant="iron" padding="lg" className="text-center py-14">
                <p className="text-xs italic" style={{ color: 'var(--bw-text-muted)' }}>
                  No items match your filter criteria.
                </p>
              </ArenaPanel>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {filteredRecords.map((rec) => {
                  const thumbUrl = thumbnails.get(rec.archiveId);
                  const isPsd = rec.classification === 'PHOTOSHOP_TEMPLATE';
                  const variationsCount = playableCards.filter((p) => p.archiveId === rec.archiveId).length;
                  const sideStatus = getCardArchiveSideStatus(rec);

                  return (
                    <div
                      key={rec.archiveId}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedRecord(rec)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedRecord(rec);
                        }
                      }}
                      style={{
                        backgroundColor: 'var(--bw-surface-iron-950)',
                        borderColor: 'var(--bw-border-iron)',
                        borderRadius: 'var(--bw-radius-panel)',
                        boxShadow: 'var(--bw-shadow-plate)',
                      }}
                      className="group relative border hover:border-[var(--bw-border-brass-strong)] transition-colors duration-150 motion-reduce:transition-none cursor-pointer overflow-hidden flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bw-focus-ring)]"
                    >
                      {/* Top Badges Bar */}
                      <div className="p-2 flex flex-wrap items-center justify-between gap-1 z-10">
                        <div className="flex flex-wrap items-center gap-1">
                          <ArenaStatusBadge status="neutral" className="bw-font-mono px-1.5 py-0 text-[9px]">
                            {rec.originalCreationYear || 'UNDATED'}
                          </ArenaStatusBadge>
                          {sideStatus === 'PAIRED' && (
                            <ArenaStatusBadge status="success" className="px-1.5 py-0 text-[8px]">
                              2 SIDES
                            </ArenaStatusBadge>
                          )}
                          {sideStatus === 'FRONT_ONLY' && (
                            <ArenaStatusBadge status="cobalt" className="px-1.5 py-0 text-[8px]">
                              FRONT
                            </ArenaStatusBadge>
                          )}
                          {sideStatus === 'BACK_ONLY' && (
                            <ArenaStatusBadge status="neutral" className="px-1.5 py-0 text-[8px]">
                              BACK
                            </ArenaStatusBadge>
                          )}
                          {sideStatus === 'SIDE_UNKNOWN' && (
                            <ArenaStatusBadge status="warning" className="px-1.5 py-0 text-[8px]">
                              UNKNOWN
                            </ArenaStatusBadge>
                          )}
                          {rec.isDemoData && (
                            <ArenaStatusBadge status="crimson" className="px-1.5 py-0 text-[8px]">
                              DEMO
                            </ArenaStatusBadge>
                          )}
                        </div>
                        {variationsCount > 0 && (
                          <ArenaStatusBadge status="active" className="bw-font-mono px-1.5 py-0 text-[8px]">
                            {variationsCount} {variationsCount === 1 ? 'Variation' : 'Variations'}
                          </ArenaStatusBadge>
                        )}
                      </div>

                      {/* Card Scan Viewport */}
                      <div
                        className="relative w-full h-44 sm:h-52 overflow-hidden flex items-center justify-center p-2"
                        style={{ backgroundColor: 'var(--bw-surface-obsidian)' }}
                      >
                        {thumbUrl ? (
                          <img
                            src={thumbUrl}
                            alt={rec.originalFileName}
                            className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                          />
                        ) : isPsd ? (
                          <div
                            className="flex flex-col items-center justify-center space-y-1.5"
                            style={{ color: 'var(--bw-cobalt-bright)' }}
                          >
                            <FileCode className="w-10 h-10" aria-hidden="true" />
                            <span className="text-[9px] font-black uppercase tracking-wider">
                              PSD TEMPLATE
                            </span>
                          </div>
                        ) : (
                          <Archive
                            className="w-8 h-8"
                            style={{ color: 'var(--bw-text-muted)' }}
                            aria-hidden="true"
                          />
                        )}
                      </div>

                      {/* Bottom Info Bar */}
                      <div
                        className="p-2.5 border-t"
                        style={{
                          backgroundColor: 'var(--bw-surface-iron-950)',
                          borderColor: 'var(--bw-divider-subtle)',
                        }}
                      >
                        <div
                          className="text-[11px] font-bold truncate"
                          style={{ color: 'var(--bw-text-primary)' }}
                          title={rec.originalFileName}
                        >
                          {rec.originalFileName}
                        </div>
                        <div
                          className="bw-font-mono text-[9px] flex items-center justify-between mt-1"
                          style={{ color: 'var(--bw-text-muted)' }}
                        >
                          <span>{formatFileSize(rec.originalFileSize)}</span>
                          <span
                            className="uppercase font-bold"
                            style={{ color: 'var(--bw-brass-bright)' }}
                          >
                            {rec.sourceProvider === 'GOOGLE_DRIVE' ? 'Drive' : 'Upload'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: DIGITAL PLAYABLE VARIATIONS */}
        {activeTab === 'PLAYABLE_CARDS' && (
          <div id="archive-panel-playable" role="tabpanel">
            {filteredPlayableCards.length === 0 ? (
              <ArenaPanel variant="iron" padding="lg" className="text-center py-14 space-y-2">
                <p className="text-xs italic" style={{ color: 'var(--bw-text-muted)' }}>
                  No playable digital cards have been spawned from historical scans yet.
                </p>
                <p className="text-[11px]" style={{ color: 'var(--bw-text-secondary)' }}>
                  Select any historical scan in the &ldquo;Historical Card Scans&rdquo; tab and click &ldquo;Create Playable Variation&rdquo;.
                </p>
              </ArenaPanel>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-4 gap-y-6">
                {filteredPlayableCards.map((playCard) => {
                  const sourceScan = records.find((r) => r.archiveId === playCard.archiveId);
                  const thumbUrl = playCard.archiveId ? thumbnails.get(playCard.archiveId) : undefined;

                  const playCardAny = playCard as PlayableCardDefinition & {
                    subtype?: string;
                    isWorkStudy?: boolean;
                  };
                  const supFlag = isSupervisorCard(playCard) || undefined;
                  const uniqFlag = isUniqueCard(playCard) || undefined;
                  const cardViewData: GameViewCard = {
                    id: playCard.playableCardId,
                    templateId: playCard.playableCardId,
                    name: playCard.displayName,
                    cardType: playCard.cardType,
                    rarity: (normalizeCardRarity(playCard.rarity) || playCard.rarity) as any,
                    department: playCard.department,
                    shiftCost: playCard.shiftCost,
                    attack: playCard.attack !== undefined ? playCard.attack : playCard.efficiency,
                    health: playCard.health !== undefined ? playCard.health : playCard.stamina,
                    maxHealth: playCard.maxHealth !== undefined ? playCard.maxHealth : (playCard.maxStamina || playCard.stamina),
                    efficiency: playCard.efficiency,
                    stamina: playCard.stamina,
                    maxStamina: playCard.maxStamina,
                    influence: playCard.influence,
                    isSupervisor: supFlag,
                    isUnique: uniqFlag,
                    subtype: supFlag ? 'SUPERVISOR' : playCardAny.subtype,
                    isWorkStudy: playCardAny.isWorkStudy,
                    isGuard: (playCard.keywords || []).some((k) => k.toLowerCase().includes('guard')),
                    keywords: playCard.keywords,
                    abilityName: playCard.abilityName || undefined,
                    abilityDesc: playCard.abilityDesc || undefined,
                    flavor: playCard.flavor,
                    avatarGradient: 'from-amber-600 to-amber-900',
                    iconName: 'Wrench',
                    imageUrl: thumbUrl,
                    artworkPositioning: playCard.artworkPositioning ? { ...playCard.artworkPositioning } : undefined,
                  };

                  return (
                    <div key={playCard.playableCardId} className="flex flex-col items-center">
                      <CardView
                        card={cardViewData}
                        size="standard"
                        onClick={() => sourceScan && setSelectedRecord(sourceScan)}
                      />
                      <div className="text-[10px] text-center mt-2">
                        <span className="font-bold" style={{ color: 'var(--bw-brass-bright)' }}>
                          {playCard.variationName}
                        </span>
                        {sourceScan && (
                          <div
                            className="text-[9px] truncate max-w-[160px]"
                            style={{ color: 'var(--bw-text-muted)' }}
                            title={sourceScan.originalFileName}
                          >
                            From: {sourceScan.originalFileName}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: PLAYER DATA & TELEMETRY */}
        {activeTab === 'PLAYER_TELEMETRY' && (
          <div id="archive-panel-telemetry" role="tabpanel">
            <PlayerTelemetryPanel adminAccessCode={adminAccessCode} />
          </div>
        )}

        {/* TAB 5: LIVE DROPS & PACKS */}
        {activeTab === 'LIVE_DROPS' && (
          <div id="archive-panel-live-drops" role="tabpanel">
            <LiveCardsPublisherPanel
              adminAccessCode={adminAccessCode}
              localPlayableCards={playableCards}
            />
          </div>
        )}
      </div>

      {/* Modals (Protected & Untouched per DS-2E Scope) */}
      <ImportModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImportComplete={refreshArchive}
        onCreatePlayableFromId={async (archiveId) => {
          const rec = records.find((r) => r.archiveId === archiveId) || (await archiveStorage.getArchiveRecord(archiveId));
          if (rec && mountedRef.current) {
            setEditingPlayableCard(null);
            setCreatePlayableRecord(rec);
          }
        }}
      />

      <ArchiveCardDetailModal
        record={selectedRecord}
        onClose={() => setSelectedRecord(null)}
        onRecordUpdated={refreshArchive}
        onRecordDeleted={refreshArchive}
        onCreatePlayableVariation={async (archiveId) => {
          setSelectedRecord(null);
          const rec = records.find((r) => r.archiveId === archiveId) || (await archiveStorage.getArchiveRecord(archiveId));
          if (rec && mountedRef.current) {
            setEditingPlayableCard(null);
            setCreatePlayableRecord(rec);
          }
        }}
        onEditPlayableVariation={(rec, playable) => {
          setSelectedRecord(null);
          setEditingPlayableCard(playable);
          setCreatePlayableRecord(rec);
        }}
      />

      <CreatePlayableCardModal
        archiveRecord={createPlayableRecord}
        initialPlayableCard={editingPlayableCard}
        isOpen={Boolean(createPlayableRecord)}
        onClose={() => {
          setCreatePlayableRecord(null);
          setEditingPlayableCard(null);
        }}
        onCardCreated={(newCard) => {
          refreshArchive();
          showToast(`Playable card "${newCard.displayName}" created and saved to Card Collection!`);
        }}
        onCardUpdated={(updatedCard) => {
          refreshArchive();
          showToast(`Playable card "${updatedCard.displayName}" updated and saved to Card Collection!`);
        }}
      />

      <GoogleDriveSetupModal
        isOpen={driveSetupOpen}
        onClose={() => setDriveSetupOpen(false)}
      />

      <LinkScansModal
        isOpen={linkScansModalOpen}
        onClose={() => setLinkScansModalOpen(false)}
        onLinkComplete={() => {
          refreshArchive();
          showToast('Cards successfully linked into one physical card!');
        }}
        records={records}
      />
    </ArenaPageShell>
  );
};
