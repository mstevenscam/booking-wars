/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Archive Live Drops & Card Packs Publisher (Admin Only)
 *
 * Allows the Archive administrator to bundle custom local PlayableCardDefinitions
 * (plus compressed WebP artwork read-only from IndexedDB) into Live Drops or
 * Card Packs on the Arena Worker without touching player gameplay UI.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Package,
  Plus,
  Radio,
  RefreshCw,
  ShieldAlert,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type {
  LiveCardPackDeliveryMode,
  LiveCardPackSummary,
  LiveCardRecord,
  LiveCardsCatalogResponse,
} from '../../../../worker/src/protocol';
import { isBuiltInMultiplayerCardId } from '../../../../worker/src/catalog';
import { archiveStorage } from '../../archive/storage';
import {
  compressBlobToWebpBase64,
  liveCardClient,
} from '../../archive/liveCardClient';
import type { PlayableCardDefinition } from '../../archive/types';
import { ArenaButton } from '../ui/ArenaButton';
import { ArenaInput } from '../ui/ArenaInput';
import { ArenaPanel } from '../ui/ArenaPanel';
import { ArenaSelect } from '../ui/ArenaSelect';
import { ArenaStatusBadge } from '../ui/ArenaStatusBadge';
import { ArenaToggle } from '../ui/ArenaToggle';

export interface LiveCardsPublisherPanelProps {
  adminAccessCode?: string;
  localPlayableCards: PlayableCardDefinition[];
}

async function readLocalArchiveImageReadOnly(
  archiveId: string,
  side: 'FRONT' | 'BACK'
): Promise<Blob | null> {
  try {
    const primary = await archiveStorage.getArchiveBinaryForSide(archiveId, side);
    if (primary && primary.size > 0 && (!primary.type || primary.type.startsWith('image/'))) {
      return primary;
    }
    const thumb = await archiveStorage.getArchiveThumbnailForSide(archiveId, side);
    if (thumb && thumb.size > 0 && (!thumb.type || thumb.type.startsWith('image/'))) {
      return thumb;
    }
    if (side === 'FRONT') {
      const legacy = await archiveStorage.getArchiveBinary(archiveId);
      if (legacy && legacy.size > 0 && (!legacy.type || legacy.type.startsWith('image/'))) {
        return legacy;
      }
    }
  } catch {
    // Never mutate or disrupt archive storage on read fallback
  }
  return null;
}

export const LiveCardsPublisherPanel: React.FC<LiveCardsPublisherPanelProps> = ({
  adminAccessCode,
  localPlayableCards,
}) => {
  const [activeKey, setActiveKey] = useState<string>(() => (adminAccessCode ?? '').trim());
  const [keyDraft, setKeyDraft] = useState<string>('');
  const [needsKeyPrompt, setNeedsKeyPrompt] = useState<boolean>(
    () => !(adminAccessCode ?? '').trim()
  );

  const [catalog, setCatalog] = useState<LiveCardsCatalogResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Create Pack form state
  const [packName, setPackName] = useState<string>('');
  const [packDescription, setPackDescription] = useState<string>('');
  const [packDeliveryMode, setPackDeliveryMode] =
    useState<LiveCardPackDeliveryMode>('DIRECT');
  const [isCreatingPack, setIsCreatingPack] = useState<boolean>(false);
  const [busyPackId, setBusyPackId] = useState<string | null>(null);

  // Push from Local Archive state
  const [targetPackId, setTargetPackId] = useState<string>('');
  const [publishImmediately, setPublishImmediately] = useState<boolean>(true);
  const [pushingCardId, setPushingCardId] = useState<string | null>(null);
  const [busyServerCardId, setBusyServerCardId] = useState<string | null>(null);

  const loadSeqRef = useRef(0);

  const loadAdminCatalog = useCallback(async (keyToUse: string) => {
    const trimmed = keyToUse.trim();
    if (!trimmed) {
      setNeedsKeyPrompt(true);
      setCatalog(null);
      setError(null);
      return;
    }

    const seq = ++loadSeqRef.current;
    setIsLoading(true);
    setError(null);

    const res = await liveCardClient.fetchAdminLiveCatalog(trimmed);
    if (seq !== loadSeqRef.current) return;

    setIsLoading(false);
    if (!res.ok) {
      if (res.status === 401) {
        setNeedsKeyPrompt(true);
        setCatalog(null);
        setError(res.error);
      } else {
        setNeedsKeyPrompt(false);
        setError(res.error);
      }
      return;
    }

    setNeedsKeyPrompt(false);
    setCatalog(res.catalog);
  }, []);

  useEffect(() => {
    const incoming = (adminAccessCode ?? '').trim();
    if (incoming && !activeKey) {
      setActiveKey(incoming);
    }
  }, [adminAccessCode, activeKey]);

  useEffect(() => {
    if (activeKey) {
      void loadAdminCatalog(activeKey);
    } else {
      setNeedsKeyPrompt(true);
    }
  }, [activeKey, loadAdminCatalog]);

  const handleSubmitKey = (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = keyDraft.trim();
    if (!candidate) {
      setError('Enter an admin access key to open Live Drops & Packs.');
      return;
    }
    setKeyDraft('');
    setActiveKey(candidate);
    void loadAdminCatalog(candidate);
  };

  const handleCreatePack = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = packName.trim();
    if (!trimmedName) {
      setError('Enter a pack name before creating a card pack.');
      return;
    }

    setIsCreatingPack(true);
    setError(null);
    setStatusNotice(null);

    const res = await liveCardClient.upsertLivePack(activeKey, {
      name: trimmedName,
      description: packDescription.trim(),
      deliveryMode: packDeliveryMode,
      status: 'DRAFT',
    });

    setIsCreatingPack(false);
    if (!res.ok) {
      if (res.status === 401) setNeedsKeyPrompt(true);
      setError(res.error);
      return;
    }

    setPackName('');
    setPackDescription('');
    setTargetPackId(res.pack.packId);
    setStatusNotice(`Created pack "${res.pack.name}".`);
    await loadAdminCatalog(activeKey);
    await liveCardClient.bootstrapLiveCatalog();
  };

  const handleTogglePackPublish = async (pack: LiveCardPackSummary) => {
    setBusyPackId(pack.packId);
    setError(null);
    setStatusNotice(null);
    const nextPublish = pack.status !== 'PUBLISHED';

    const res = await liveCardClient.publishLivePack(activeKey, pack.packId, nextPublish);
    setBusyPackId(null);

    if (!res.ok) {
      if (res.status === 401) setNeedsKeyPrompt(true);
      setError(res.error);
      return;
    }

    setStatusNotice(
      nextPublish
        ? `Published pack "${res.pack.name}" (${res.updatedCards} card${res.updatedCards === 1 ? '' : 's'} updated).`
        : `Moved pack "${res.pack.name}" back to Draft.`
    );
    await loadAdminCatalog(activeKey);
    await liveCardClient.bootstrapLiveCatalog();
  };

  const handleDeletePack = async (pack: LiveCardPackSummary) => {
    setBusyPackId(pack.packId);
    setError(null);
    setStatusNotice(null);

    const res = await liveCardClient.deleteLivePack(activeKey, pack.packId);
    setBusyPackId(null);

    if (!res.ok) {
      if (res.status === 401) setNeedsKeyPrompt(true);
      setError(res.error);
      return;
    }

    if (targetPackId === pack.packId) {
      setTargetPackId('');
    }
    setStatusNotice(`Deleted pack "${pack.name}".`);
    await loadAdminCatalog(activeKey);
    await liveCardClient.bootstrapLiveCatalog();
  };

  const handlePushLocalCard = async (card: PlayableCardDefinition) => {
    setPushingCardId(card.playableCardId);
    setError(null);
    setStatusNotice(null);

    try {
      let frontPayload:
        | { base64: string; contentType: string; byteSize: number }
        | undefined;
      let backPayload:
        | { base64: string; contentType: string; byteSize: number }
        | undefined;

      if (card.archiveId) {
        const frontBlob = await readLocalArchiveImageReadOnly(card.archiveId, 'FRONT');
        if (frontBlob) {
          frontPayload = await compressBlobToWebpBase64(frontBlob, 768, 0.84);
        }
        const backBlob = await readLocalArchiveImageReadOnly(card.archiveId, 'BACK');
        if (backBlob) {
          backPayload = await compressBlobToWebpBase64(backBlob, 768, 0.84);
        }
      }

      const res = await liveCardClient.publishLiveCard(activeKey, {
        definition: card,
        packId: targetPackId.trim() || null,
        status: publishImmediately ? 'PUBLISHED' : 'DRAFT',
        ...(frontPayload
          ? {
              frontImageBase64: frontPayload.base64,
              frontContentType: frontPayload.contentType,
            }
          : {}),
        ...(backPayload
          ? {
              backImageBase64: backPayload.base64,
              backContentType: backPayload.contentType,
            }
          : {}),
      });

      if (!res.ok) {
        if (res.status === 401) setNeedsKeyPrompt(true);
        setError(res.error);
        return;
      }

      await loadAdminCatalog(activeKey);
      await liveCardClient.bootstrapLiveCatalog();
      setStatusNotice(
        publishImmediately
          ? `"${card.displayName}" published live to the Arena catalog.`
          : `"${card.displayName}" uploaded as Draft.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to prepare or upload card artwork.'
      );
    } finally {
      setPushingCardId(null);
    }
  };

  const handleToggleServerCardStatus = async (record: LiveCardRecord) => {
    setBusyServerCardId(record.playableCardId);
    setError(null);
    setStatusNotice(null);

    const nextStatus: 'DRAFT' | 'PUBLISHED' =
      record.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    const res = await liveCardClient.setLiveCardStatus(activeKey, record.playableCardId, {
      status: nextStatus,
      packId: record.packId,
    });
    setBusyServerCardId(null);

    if (!res.ok) {
      if (res.status === 401) setNeedsKeyPrompt(true);
      setError(res.error);
      return;
    }

    await loadAdminCatalog(activeKey);
    await liveCardClient.bootstrapLiveCatalog();
    setStatusNotice(
      nextStatus === 'PUBLISHED'
        ? `"${record.definition.displayName}" is now Live.`
        : `"${record.definition.displayName}" moved to Draft (hidden from players).`
    );
  };

  const handleDeleteServerCard = async (record: LiveCardRecord) => {
    setBusyServerCardId(record.playableCardId);
    setError(null);
    setStatusNotice(null);

    const res = await liveCardClient.deleteLiveCard(activeKey, record.playableCardId);
    setBusyServerCardId(null);

    if (!res.ok) {
      if (res.status === 401) setNeedsKeyPrompt(true);
      setError(res.error);
      return;
    }

    await loadAdminCatalog(activeKey);
    await liveCardClient.bootstrapLiveCatalog();
    setStatusNotice(`Removed "${record.definition.displayName}" from server catalog.`);
  };

  const eligibleLocalCards = useMemo(
    () =>
      localPlayableCards.filter(
        (c) =>
          Boolean(c) &&
          Boolean(c.playableCardId) &&
          c.isActive !== false &&
          !isBuiltInMultiplayerCardId(c.playableCardId)
      ),
    [localPlayableCards]
  );

  const serverCardById = useMemo(() => {
    const map = new Map<string, LiveCardRecord>();
    for (const c of catalog?.cards ?? []) {
      map.set(c.playableCardId, c);
    }
    return map;
  }, [catalog]);

  const packNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of catalog?.packs ?? []) {
      map.set(p.packId, p.name);
    }
    return map;
  }, [catalog]);

  const packSelectOptions = useMemo(
    () => [
      { value: '', label: 'None (Standalone Drop)' },
      ...(catalog?.packs ?? []).map((p) => ({
        value: p.packId,
        label: `${p.name} (${p.status === 'PUBLISHED' ? 'Live' : 'Draft'})`,
      })),
    ],
    [catalog]
  );

  if (needsKeyPrompt) {
    return (
      <div data-testid="archive-live-drops-panel" className="py-4">
        <ArenaPanel
          variant="elevated"
          padding="lg"
          className="max-w-md mx-auto"
          title="Live Drops Admin Key Required"
          description="Enter the Arena Admin Key to manage server card packs and publish local Archive creations as live drops."
        >
          <form onSubmit={handleSubmitKey} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="archive-live-drops-key-input"
                className="block text-xs font-bold uppercase tracking-[0.08em]"
                style={{ color: 'var(--bw-text-secondary)' }}
              >
                Admin Key
              </label>
              <ArenaInput
                id="archive-live-drops-key-input"
                data-testid="archive-live-drops-key-input"
                type="password"
                autoComplete="off"
                value={keyDraft}
                onChange={setKeyDraft}
                placeholder="Enter admin access key"
                leadingContent={<KeyRound className="w-3.5 h-3.5" aria-hidden="true" />}
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 text-xs rounded-lg px-3 py-2 border"
                style={{
                  backgroundColor: 'var(--bw-crimson-deep)',
                  borderColor: 'var(--bw-border-crimson)',
                  color: 'var(--bw-crimson-bright)',
                }}
              >
                <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <ArenaButton
              type="submit"
              variant="primary"
              size="md"
              fullWidth
              loading={isLoading}
              data-testid="archive-live-drops-key-submit"
              leftIcon={<KeyRound className="w-4 h-4" aria-hidden="true" />}
            >
              Unlock Live Drops
            </ArenaButton>
          </form>
        </ArenaPanel>
      </div>
    );
  }

  const packs = catalog?.packs ?? [];
  const serverCards = catalog?.cards ?? [];

  return (
    <div data-testid="archive-live-drops-panel" className="space-y-6">
      {/* Status / Error Feedback */}
      {error && (
        <ArenaPanel
          variant="iron"
          padding="sm"
          role="alert"
          style={{
            backgroundColor: 'var(--bw-crimson-deep)',
            borderColor: 'var(--bw-border-crimson)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2" style={{ color: 'var(--bw-crimson-bright)' }}>
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <div className="flex items-center gap-2">
              <ArenaButton
                variant="utility"
                size="sm"
                onClick={() => void loadAdminCatalog(activeKey)}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Retry
              </ArenaButton>
              <ArenaButton
                variant="utility"
                size="sm"
                onClick={() => {
                  setActiveKey('');
                  setNeedsKeyPrompt(true);
                  setError(null);
                }}
              >
                Change Key
              </ArenaButton>
            </div>
          </div>
        </ArenaPanel>
      )}

      {statusNotice && (
        <ArenaPanel
          variant="iron"
          padding="sm"
          role="status"
          style={{
            borderColor: 'var(--bw-border-brass-strong)',
            backgroundColor: 'rgba(185, 139, 58, 0.12)',
          }}
        >
          <div className="flex items-center justify-between gap-3 text-xs">
            <span style={{ color: 'var(--bw-brass-bright)' }}>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-[11px] font-semibold uppercase tracking-wider cursor-pointer"
              style={{ color: 'var(--bw-text-muted)' }}
            >
              Dismiss
            </button>
          </div>
        </ArenaPanel>
      )}

      {/* Top Catalog Header Strip */}
      <ArenaPanel
        variant="elevated"
        padding="md"
        title="Live Drops & Server Card Packs"
        description="Publish custom Archive cards directly to the online Arena catalog without rebuilding or redeploying the game."
        headerActions={
          <div className="flex flex-wrap items-center gap-2">
            {catalog && (
              <ArenaStatusBadge status="active" className="bw-font-mono">
                Catalog v{catalog.catalogVersion}
              </ArenaStatusBadge>
            )}
            <ArenaButton
              variant="utility"
              size="sm"
              loading={isLoading}
              onClick={() => void loadAdminCatalog(activeKey)}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Refresh
            </ArenaButton>
            <ArenaButton
              variant="utility"
              size="sm"
              onClick={() => {
                setActiveKey('');
                setNeedsKeyPrompt(true);
                setError(null);
              }}
            >
              Change Key
            </ArenaButton>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div
            className="rounded-lg border px-3 py-2.5 flex items-center justify-between"
            style={{
              backgroundColor: 'var(--bw-surface-obsidian)',
              borderColor: 'var(--bw-border-iron)',
            }}
          >
            <span style={{ color: 'var(--bw-text-muted)' }}>Server Packs</span>
            <span className="bw-font-mono text-base font-black" style={{ color: 'var(--bw-text-primary)' }}>
              {packs.length}
            </span>
          </div>
          <div
            className="rounded-lg border px-3 py-2.5 flex items-center justify-between"
            style={{
              backgroundColor: 'var(--bw-surface-obsidian)',
              borderColor: 'var(--bw-border-iron)',
            }}
          >
            <span style={{ color: 'var(--bw-text-muted)' }}>Live Cards</span>
            <span className="bw-font-mono text-base font-black" style={{ color: 'var(--bw-emerald-bright)' }}>
              {serverCards.filter((c) => c.status === 'PUBLISHED').length}
            </span>
          </div>
          <div
            className="rounded-lg border px-3 py-2.5 flex items-center justify-between"
            style={{
              backgroundColor: 'var(--bw-surface-obsidian)',
              borderColor: 'var(--bw-border-iron)',
            }}
          >
            <span style={{ color: 'var(--bw-text-muted)' }}>Draft Cards</span>
            <span className="bw-font-mono text-base font-black" style={{ color: 'var(--bw-brass-bright)' }}>
              {serverCards.filter((c) => c.status === 'DRAFT').length}
            </span>
          </div>
        </div>
      </ArenaPanel>

      {/* Section 1: Create / Manage Card Packs */}
      <ArenaPanel
        variant="iron"
        padding="md"
        title="Create / Manage Card Packs"
        description="Group upcoming drops into named packs. Direct drops enter player catalogs on publish; locked packs stay reserved for future rewards."
      >
        <div className="space-y-5">
          <form
            onSubmit={handleCreatePack}
            className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-4">
              <ArenaInput
                size="sm"
                label="Pack Name"
                data-testid="live-pack-name-input"
                value={packName}
                onChange={setPackName}
                placeholder="e.g. Night Shift Expansion"
              />
            </div>

            <div className="md:col-span-4">
              <ArenaInput
                size="sm"
                label="Description"
                value={packDescription}
                onChange={setPackDescription}
                placeholder="Optional release notes..."
              />
            </div>

            <div className="md:col-span-2">
              <ArenaSelect
                size="sm"
                label="Delivery Mode"
                aria-label="Pack delivery mode"
                value={packDeliveryMode}
                onChange={(val) =>
                  setPackDeliveryMode(
                    val === 'LOCKED_PACK' ? 'LOCKED_PACK' : 'DIRECT'
                  )
                }
                options={[
                  { value: 'DIRECT', label: 'Direct Drop' },
                  { value: 'LOCKED_PACK', label: 'Locked Pack' },
                ]}
              />
            </div>

            <div className="md:col-span-2">
              <ArenaButton
                type="submit"
                variant="primary"
                size="sm"
                fullWidth
                loading={isCreatingPack}
                data-testid="live-pack-create-btn"
                leftIcon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Create Pack
              </ArenaButton>
            </div>
          </form>

          {packs.length === 0 ? (
            <div
              className="rounded-lg border px-4 py-6 text-center text-xs italic"
              style={{
                backgroundColor: 'var(--bw-surface-obsidian)',
                borderColor: 'var(--bw-border-iron)',
                color: 'var(--bw-text-muted)',
              }}
            >
              No server packs created yet. Create a pack above or push standalone live drops below.
            </div>
          ) : (
            <div className="space-y-2.5">
              {packs.map((pack) => {
                const isPublished = pack.status === 'PUBLISHED';
                const isBusy = busyPackId === pack.packId;
                return (
                  <div
                    key={pack.packId}
                    className="rounded-lg border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    style={{
                      backgroundColor: 'var(--bw-surface-obsidian)',
                      borderColor: isPublished
                        ? 'var(--bw-border-brass)'
                        : 'var(--bw-border-iron)',
                    }}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Package
                          className="w-4 h-4 shrink-0"
                          style={{ color: 'var(--bw-brass-bright)' }}
                          aria-hidden="true"
                        />
                        <span
                          className="text-sm font-bold truncate"
                          style={{ color: 'var(--bw-text-primary)' }}
                        >
                          {pack.name}
                        </span>
                        <ArenaStatusBadge status={isPublished ? 'success' : 'warning'}>
                          {isPublished ? 'Published' : 'Draft'}
                        </ArenaStatusBadge>
                        <ArenaStatusBadge status="neutral" className="bw-font-mono">
                          {pack.deliveryMode}
                        </ArenaStatusBadge>
                        <ArenaStatusBadge status="cobalt" className="bw-font-mono">
                          {pack.cardCount} {pack.cardCount === 1 ? 'Card' : 'Cards'}
                        </ArenaStatusBadge>
                      </div>
                      {pack.description && (
                        <p
                          className="text-xs truncate"
                          style={{ color: 'var(--bw-text-secondary)' }}
                        >
                          {pack.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <ArenaButton
                        variant={isPublished ? 'utility' : 'secondary'}
                        size="sm"
                        loading={isBusy}
                        onClick={() => void handleTogglePackPublish(pack)}
                        leftIcon={
                          isPublished ? (
                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                          )
                        }
                      >
                        {isPublished ? 'Unpublish' : 'Publish Pack'}
                      </ArenaButton>

                      <ArenaButton
                        variant="destructive"
                        size="sm"
                        disabled={isBusy}
                        data-testid="live-pack-delete-btn"
                        aria-label={`Delete pack ${pack.name}`}
                        onClick={() => void handleDeletePack(pack)}
                        leftIcon={<Trash2 className="w-3.5 h-3.5" aria-hidden="true" />}
                      >
                        Delete
                      </ArenaButton>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ArenaPanel>

      {/* Section 2: Push From Local Archive */}
      <ArenaPanel
        variant="iron"
        padding="md"
        title="Push From Local Archive"
        description="Select a custom Playable Variation from your local IndexedDB Archive to compress its artwork to WebP and publish it to the server."
      >
        <div className="space-y-4">
          <div
            className="rounded-lg border p-3 flex flex-col md:flex-row md:items-center justify-between gap-4"
            style={{
              backgroundColor: 'var(--bw-surface-obsidian)',
              borderColor: 'var(--bw-border-iron)',
            }}
          >
            <div className="w-full md:max-w-xs">
              <ArenaSelect
                size="sm"
                label="Target Pack"
                aria-label="Target pack for pushed cards"
                value={targetPackId}
                onChange={setTargetPackId}
                options={packSelectOptions}
              />
            </div>

            <div className="md:pt-4">
              <ArenaToggle
                checked={publishImmediately}
                onChange={setPublishImmediately}
                label="Publish Immediately"
                description={
                  publishImmediately
                    ? 'Card enters player catalogs right after upload.'
                    : 'Upload as Draft so you can bundle and publish later.'
                }
              />
            </div>
          </div>

          {eligibleLocalCards.length === 0 ? (
            <div
              className="rounded-lg border px-4 py-8 text-center space-y-1.5"
              style={{
                backgroundColor: 'var(--bw-surface-obsidian)',
                borderColor: 'var(--bw-border-iron)',
              }}
            >
              <Layers
                className="w-6 h-6 mx-auto"
                style={{ color: 'var(--bw-text-muted)' }}
                aria-hidden="true"
              />
              <p className="text-xs font-semibold" style={{ color: 'var(--bw-text-secondary)' }}>
                No custom local playable cards found in IndexedDB.
              </p>
              <p className="text-[11px]" style={{ color: 'var(--bw-text-muted)' }}>
                Import a physical scan under Historical Card Scans and use &ldquo;Create Playable Variation&rdquo; before pushing it live.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {eligibleLocalCards.map((card) => {
                const existingServer = serverCardById.get(card.playableCardId);
                const isPushing = pushingCardId === card.playableCardId;
                const attackVal = card.attack ?? card.efficiency ?? 0;
                const healthVal = card.health ?? card.stamina ?? 0;

                return (
                  <div
                    key={card.playableCardId}
                    className="rounded-lg border p-3 flex items-center justify-between gap-3"
                    style={{
                      backgroundColor: 'var(--bw-surface-obsidian)',
                      borderColor: 'var(--bw-border-iron)',
                    }}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="text-xs font-bold truncate"
                          style={{ color: 'var(--bw-text-primary)' }}
                        >
                          {card.displayName}
                        </span>
                        {existingServer && (
                          <ArenaStatusBadge
                            status={
                              existingServer.status === 'PUBLISHED' ? 'success' : 'warning'
                            }
                          >
                            {existingServer.status === 'PUBLISHED' ? 'On Server: Live' : 'On Server: Draft'}
                          </ArenaStatusBadge>
                        )}
                      </div>
                      <div
                        className="bw-font-mono text-[10px] flex flex-wrap items-center gap-2"
                        style={{ color: 'var(--bw-text-muted)' }}
                      >
                        <span>{card.cardType}</span>
                        <span>· {card.department}</span>
                        <span>· Cost {card.shiftCost}</span>
                        {card.cardType === 'CHARACTER' && (
                          <span>
                            · {attackVal}/{healthVal}
                          </span>
                        )}
                        {card.abilityName && <span>· {card.abilityName}</span>}
                      </div>
                      <div
                        className="bw-font-mono text-[10px] truncate"
                        style={{ color: 'var(--bw-text-muted)' }}
                        title={card.playableCardId}
                      >
                        ID: {card.playableCardId}
                      </div>
                    </div>

                    <ArenaButton
                      variant={publishImmediately ? 'primary' : 'secondary'}
                      size="sm"
                      loading={isPushing}
                      disabled={pushingCardId !== null && !isPushing}
                      onClick={() => void handlePushLocalCard(card)}
                      leftIcon={<UploadCloud className="w-3.5 h-3.5" aria-hidden="true" />}
                      className="shrink-0"
                    >
                      {publishImmediately ? 'Publish Live' : 'Push Draft'}
                    </ArenaButton>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ArenaPanel>

      {/* Section 3: Live & Draft Server Cards */}
      <ArenaPanel
        variant="iron"
        padding="md"
        title="Live & Draft Server Cards"
        description="Manage cards currently stored on the Arena server, toggle visibility, or remove retired drops."
      >
        {serverCards.length === 0 ? (
          <div
            className="rounded-lg border px-4 py-8 text-center text-xs italic"
            style={{
              backgroundColor: 'var(--bw-surface-obsidian)',
              borderColor: 'var(--bw-border-iron)',
              color: 'var(--bw-text-muted)',
            }}
          >
            No live or draft cards exist on the Arena server yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {serverCards.map((rec) => {
              const def = rec.definition;
              const isLive = rec.status === 'PUBLISHED';
              const isBusy = busyServerCardId === rec.playableCardId;
              const attackVal = def.attack ?? def.efficiency ?? 0;
              const healthVal = def.health ?? def.stamina ?? 0;
              const packLabel = rec.packId
                ? packNameById.get(rec.packId) ?? rec.packId
                : 'Standalone Drop';

              return (
                <div
                  key={rec.playableCardId}
                  className="rounded-lg border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--bw-surface-obsidian)',
                    borderColor: isLive
                      ? 'var(--bw-border-brass)'
                      : 'var(--bw-border-iron)',
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-12 h-16 rounded border shrink-0 overflow-hidden flex items-center justify-center"
                      style={{
                        backgroundColor: 'var(--bw-surface-iron-950)',
                        borderColor: 'var(--bw-border-iron)',
                      }}
                    >
                      {rec.frontArtUrl ? (
                        <img
                          src={rec.frontArtUrl}
                          alt={def.displayName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Layers
                          className="w-5 h-5"
                          style={{ color: 'var(--bw-text-muted)' }}
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="text-sm font-bold truncate"
                          style={{ color: 'var(--bw-text-primary)' }}
                        >
                          {def.displayName}
                        </span>
                        <ArenaStatusBadge status={isLive ? 'success' : 'warning'}>
                          {isLive ? 'Live' : 'Draft'}
                        </ArenaStatusBadge>
                        <ArenaStatusBadge status="neutral" className="bw-font-mono">
                          v{rec.version}
                        </ArenaStatusBadge>
                      </div>

                      <div
                        className="bw-font-mono text-[10px] flex flex-wrap items-center gap-2"
                        style={{ color: 'var(--bw-text-secondary)' }}
                      >
                        <span>Cost {def.shiftCost}</span>
                        {def.cardType === 'CHARACTER' ? (
                          <span>
                            · {attackVal}/{healthVal}
                          </span>
                        ) : (
                          <span>· {def.cardType}</span>
                        )}
                        <span>· {def.department}</span>
                        {def.abilityName && <span>· {def.abilityName}</span>}
                        <span>· Pack: {packLabel}</span>
                      </div>

                      <div
                        className="bw-font-mono text-[10px] truncate"
                        style={{ color: 'var(--bw-text-muted)' }}
                      >
                        {rec.playableCardId}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <ArenaButton
                      variant={isLive ? 'utility' : 'secondary'}
                      size="sm"
                      loading={isBusy}
                      onClick={() => void handleToggleServerCardStatus(rec)}
                      leftIcon={
                        isLive ? (
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        )
                      }
                    >
                      {isLive ? 'Hide' : 'Publish'}
                    </ArenaButton>

                    <ArenaButton
                      variant="destructive"
                      size="sm"
                      disabled={isBusy}
                      aria-label={`Delete server card ${def.displayName}`}
                      onClick={() => void handleDeleteServerCard(rec)}
                      leftIcon={<Trash2 className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      Delete
                    </ArenaButton>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </ArenaPanel>
    </div>
  );
};
