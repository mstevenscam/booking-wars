/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Silent Live Cards Catalog Loader & Admin Publisher Client
 *
 * - Public `bootstrapLiveCatalog()` fetches `/api/live-cards` silently on startup,
 *   hydrates `cardBridge` + `setLiveMultiplayerCards` without touching IndexedDB,
 *   and degrades gracefully when offline or in SSR/Node environments.
 * - Admin methods communicate with `/api/admin/live-cards/*` using `X-Admin-Key`.
 */

import type {
  LiveCardPackDeliveryMode,
  LiveCardPackSummary,
  LiveCardRecord,
  LiveCardsCatalogResponse,
  SlotPrizePoolCard,
  SlotPrizeSpinResult,
} from '../../../worker/src/protocol';
import { setLiveMultiplayerCards } from '../../../worker/src/catalog';
import { getArenaHttpBaseUrl, loadAuthSessionToken } from '../multiplayer/config';
import { cardBridge } from './cardBridge';
import type { PlayableCardDefinition } from './types';

export type LiveCardApiResult<T> =
  | ({ ok: true } & T)
  | { ok: false; status: number; error: string };

// Keep raw binary <= 250 KB so base64 (~333 KB) stays safely under the server's 360k char D1 cap
const MAX_TARGET_WEBP_BYTES = 250_000;

async function readBlobAsBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    const buf = await blob.arrayBuffer();
    return new Uint8Array(buf);
  }
  if (typeof FileReader !== 'undefined') {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error || new Error('Failed to read blob.'));
      reader.readAsDataURL(blob);
    });
    const commaIdx = dataUrl.indexOf(',');
    const base64Part = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
    return base64ToBytes(base64Part);
  }
  throw new Error('Blob binary reader is unavailable in this environment.');
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function encodeCanvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  if (typeof canvas.toBlob === 'function') {
    const blob = await new Promise<Blob | null>((resolve) => {
      try {
        canvas.toBlob((result) => resolve(result), mimeType, quality);
      } catch {
        resolve(null);
      }
    });
    if (blob && blob.size > 0) {
      return blob;
    }
  }
  if (typeof canvas.toDataURL === 'function') {
    try {
      const dataUrl = canvas.toDataURL(mimeType, quality);
      const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
      if (match) {
        const bytes = base64ToBytes(match[2]);
        return new Blob([bytes as BlobPart], { type: match[1] });
      }
    } catch {
      // Ignore canvas taint/encode error
    }
  }
  return null;
}

async function drawBlobToCanvas(
  blob: Blob,
  maxDimension: number
): Promise<HTMLCanvasElement | null> {
  if (typeof document === 'undefined') return null;

  const safeMax = Math.max(64, Math.floor(maxDimension));
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      try {
        const longest = Math.max(bitmap.width || 1, bitmap.height || 1);
        const scale = Math.min(1, safeMax / longest);
        const width = Math.max(1, Math.round(bitmap.width * scale));
        const height = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.drawImage(bitmap, 0, 0, width, height);
        return canvas;
      } finally {
        if (typeof bitmap.close === 'function') {
          bitmap.close();
        }
      }
    } catch {
      // Fall through to HTMLImageElement loader
    }
  }

  if (
    typeof Image !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = objectUrl;
      });
      const srcW = img.naturalWidth || img.width || 1;
      const srcH = img.naturalHeight || img.height || 1;
      const scale = Math.min(1, safeMax / Math.max(srcW, srcH));
      const width = Math.max(1, Math.round(srcW * scale));
      const height = Math.max(1, Math.round(srcH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, width, height);
      return canvas;
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  return null;
}

/**
 * Compresses an image Blob in-memory using an offscreen Canvas to WebP (with
 * clean raw-bytes fallback when Canvas is unavailable). Never mutates IndexedDB.
 */
export async function compressBlobToWebpBase64(
  blob: Blob,
  maxDimension = 768,
  quality = 0.84
): Promise<{ base64: string; contentType: string; byteSize: number }> {
  const clampedQuality = Math.min(0.98, Math.max(0.25, quality));

  try {
    const canvas = await drawBlobToCanvas(blob, maxDimension);
    if (canvas) {
      let encoded = await encodeCanvasToBlob(canvas, 'image/webp', clampedQuality);
      if (encoded && encoded.size > MAX_TARGET_WEBP_BYTES && clampedQuality > 0.65) {
        const tighter = await encodeCanvasToBlob(canvas, 'image/webp', 0.68);
        if (tighter && tighter.size > 0 && tighter.size < encoded.size) {
          encoded = tighter;
        }
      }
      if (encoded && encoded.size > 0) {
        const bytes = await readBlobAsBytes(encoded);
        return {
          base64: bytesToBase64(bytes),
          contentType: encoded.type || 'image/webp',
          byteSize: bytes.byteLength,
        };
      }
    }
  } catch {
    // Fallback to raw bytes below
  }

  const rawBytes = await readBlobAsBytes(blob);
  const fallbackType =
    blob.type && blob.type.trim().length > 0 ? blob.type.trim() : 'image/png';
  return {
    base64: bytesToBase64(rawBytes),
    contentType: fallbackType,
    byteSize: rawBytes.byteLength,
  };
}

function resolveApiAssetUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('/assets/')
  ) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    return `${getArenaHttpBaseUrl()}${trimmed}`;
  }
  return trimmed;
}

function normalizeLiveCardRecord(record: LiveCardRecord): LiveCardRecord {
  return {
    ...record,
    frontArtUrl: resolveApiAssetUrl(record.frontArtUrl),
    backArtUrl: resolveApiAssetUrl(record.backArtUrl),
  };
}

function normalizePrizePoolCard(card: SlotPrizePoolCard): SlotPrizePoolCard {
  return {
    ...card,
    frontArtUrl: resolveApiAssetUrl(card.frontArtUrl),
  };
}

function normalizeLiveCatalog(catalog: LiveCardsCatalogResponse): LiveCardsCatalogResponse {
  const prizePoolCards = Array.isArray(catalog.prizePoolCards)
    ? catalog.prizePoolCards.map(normalizePrizePoolCard)
    : [];
  const unlockedLiveCardIds = Array.isArray(catalog.unlockedLiveCardIds)
    ? catalog.unlockedLiveCardIds.filter((id): id is string => typeof id === 'string')
    : [];

  return {
    catalogVersion: Number(catalog.catalogVersion) || 0,
    packs: Array.isArray(catalog.packs) ? catalog.packs : [],
    cards: Array.isArray(catalog.cards) ? catalog.cards.map(normalizeLiveCardRecord) : [],
    prizePoolCards,
    unlockedLiveCardIds,
  };
}

export class LiveCardClient {
  private prizePoolCards: SlotPrizePoolCard[] = [];
  private unlockedLiveCardIds: string[] = [];
  private listeners = new Set<() => void>();

  public getPrizePoolCards(): SlotPrizePoolCard[] {
    return [...this.prizePoolCards];
  }

  public getUnlockedLiveCardIds(): string[] {
    return [...this.unlockedLiveCardIds];
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // Ignore subscriber error
      }
    }
  }
  private async adminRequest<T extends object>(
    path: string,
    adminKey: string,
    init?: RequestInit
  ): Promise<LiveCardApiResult<T>> {
    const trimmedKey = (adminKey || '').trim();
    if (!trimmedKey) {
      return { ok: false, status: 401, error: 'Admin access key is required.' };
    }
    if (typeof fetch !== 'function') {
      return { ok: false, status: 0, error: 'Fetch API is unavailable in this environment.' };
    }

    const headers: Record<string, string> = {
      ...(init?.headers as Record<string, string> | undefined),
      'X-Admin-Key': trimmedKey,
    };
    if (init?.body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    try {
      const res = await fetch(`${getArenaHttpBaseUrl()}${path}`, {
        ...init,
        headers,
      });
      let data: (T & { ok?: boolean; error?: string }) | null = null;
      try {
        data = (await res.json()) as T & { ok?: boolean; error?: string };
      } catch {
        data = null;
      }

      if (res.ok && data?.ok) {
        return { ...(data as T), ok: true };
      }

      return {
        ok: false,
        status: res.status,
        error:
          data?.error ||
          (res.status === 401
            ? 'Invalid admin access key.'
            : res.status === 503
              ? 'Live Cards service is not configured on the Arena server.'
              : 'Live Cards request failed.'),
      };
    } catch {
      return {
        ok: false,
        status: 0,
        error: 'Unable to reach Arena Live Cards endpoint.',
      };
    }
  }

  /**
   * Silently loads published live cards from `/api/live-cards` and hydrates both
   * the client CardBridge and shared multiplayer catalog validator.
   * Safe in SSR/Node and completely silent when offline.
   */
  public async bootstrapLiveCatalog(): Promise<LiveCardsCatalogResponse | null> {
    if (typeof fetch !== 'function') {
      return null;
    }

    try {
      const token = loadAuthSessionToken();
      const res = await fetch(
        `${getArenaHttpBaseUrl()}/api/live-cards`,
        token
          ? {
              method: 'GET',
              headers: {
                Authorization: `Bearer ${token}`,
              },
            }
          : {
              method: 'GET',
            }
      );
      if (!res.ok) {
        return null;
      }

      const data = (await res.json()) as {
        ok?: boolean;
        catalog?: LiveCardsCatalogResponse;
      } | null;
      if (!data?.ok || !data.catalog || !Array.isArray(data.catalog.cards)) {
        this.prizePoolCards = [];
        this.unlockedLiveCardIds = [];
        this.notifyListeners();
        return null;
      }

      const normalizedCatalog = normalizeLiveCatalog(data.catalog);
      const publishedRecords = normalizedCatalog.cards.filter(
        (rec) => rec && rec.status !== 'DRAFT' && rec.definition
      );

      this.prizePoolCards = normalizedCatalog.prizePoolCards ?? [];
      this.unlockedLiveCardIds = normalizedCatalog.unlockedLiveCardIds ?? [];

      cardBridge.setLivePublishedCards(publishedRecords);
      setLiveMultiplayerCards(publishedRecords.map((rec) => rec.definition));
      this.notifyListeners();

      if (
        typeof window !== 'undefined' &&
        typeof window.dispatchEvent === 'function' &&
        typeof CustomEvent === 'function'
      ) {
        window.dispatchEvent(
          new CustomEvent('bw-live-catalog-updated', { detail: normalizedCatalog })
        );
      }

      return normalizedCatalog;
    } catch {
      return null;
    }
  }

  public async executeSlotPrizeSpin(
    deckCardIds?: string[]
  ): Promise<
    | { ok: true; result: SlotPrizeSpinResult }
    | { ok: false; code?: string; error: string }
  > {
    const token = loadAuthSessionToken();
    if (!token) {
      return {
        ok: false,
        code: 'AUTH_REQUIRED',
        error: 'Sign in to spin for Shift Token prizes.',
      };
    }
    if (typeof fetch !== 'function') {
      return {
        ok: false,
        code: 'FETCH_UNAVAILABLE',
        error: 'Fetch API is unavailable in this environment.',
      };
    }

    try {
      const res = await fetch(`${getArenaHttpBaseUrl()}/api/slots/prize-spin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          deckCardIds: Array.isArray(deckCardIds) ? deckCardIds : [],
        }),
      });

      interface PrizeSpinHttpBody {
        ok?: boolean;
        result?: SlotPrizeSpinResult;
        won?: boolean;
        remainingTokens?: number;
        unlockedCard?: LiveCardRecord | null;
        reelCards?: SlotPrizeSpinResult['reelCards'];
        code?: string;
        error?: string;
      }
      let data: PrizeSpinHttpBody | null = null;
      try {
        data = (await res.json()) as PrizeSpinHttpBody;
      } catch {
        data = null;
      }

      const rawResult: SlotPrizeSpinResult | null =
        data?.result && Array.isArray(data.result.reelCards)
          ? data.result
          : typeof data?.won === 'boolean' && Array.isArray(data?.reelCards)
            ? {
                won: data.won,
                remainingTokens: Number(data.remainingTokens) || 0,
                unlockedCard: data.unlockedCard ?? null,
                reelCards: data.reelCards,
              }
            : null;

      if (!res.ok || !data?.ok || !rawResult) {
        return {
          ok: false,
          code: data?.code,
          error: data?.error || 'Unable to complete prize spin.',
        };
      }

      const normalizedUnlocked = rawResult.unlockedCard
        ? normalizeLiveCardRecord(rawResult.unlockedCard)
        : null;

      const normalizedReels = rawResult.reelCards.map((item) => ({
        ...item,
        imageUrl: resolveApiAssetUrl(item.imageUrl) || item.imageUrl,
      })) as SlotPrizeSpinResult['reelCards'];

      const normalizedResult: SlotPrizeSpinResult = {
        won: Boolean(rawResult.won),
        remainingTokens: Math.max(0, Math.floor(Number(rawResult.remainingTokens) || 0)),
        unlockedCard: normalizedUnlocked,
        reelCards: normalizedReels,
      };

      if (normalizedResult.won && normalizedUnlocked) {
        this.prizePoolCards = this.prizePoolCards.filter(
          (card) => card.playableCardId !== normalizedUnlocked.playableCardId
        );
        if (!this.unlockedLiveCardIds.includes(normalizedUnlocked.playableCardId)) {
          this.unlockedLiveCardIds = [
            ...this.unlockedLiveCardIds,
            normalizedUnlocked.playableCardId,
          ];
        }
        this.notifyListeners();
      }

      return { ok: true, result: normalizedResult };
    } catch {
      return {
        ok: false,
        code: 'NETWORK_ERROR',
        error: 'Unable to reach Arena prize spin service.',
      };
    }
  }

  public async fetchAdminLiveCatalog(
    adminKey: string
  ): Promise<LiveCardApiResult<{ catalog: LiveCardsCatalogResponse }>> {
    const res = await this.adminRequest<{ catalog?: LiveCardsCatalogResponse }>(
      '/api/admin/live-cards',
      adminKey,
      { method: 'GET' }
    );
    if (!res.ok) return res;
    if (!res.catalog) {
      return { ok: false, status: 500, error: 'Malformed catalog response from Arena server.' };
    }
    return { ok: true, catalog: normalizeLiveCatalog(res.catalog) };
  }

  public async upsertLivePack(
    adminKey: string,
    payload: {
      packId?: string;
      name: string;
      description?: string;
      deliveryMode?: LiveCardPackDeliveryMode;
      status?: 'DRAFT' | 'PUBLISHED';
    }
  ): Promise<LiveCardApiResult<{ pack: LiveCardPackSummary }>> {
    const res = await this.adminRequest<{ pack?: LiveCardPackSummary }>(
      '/api/admin/live-cards/packs',
      adminKey,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    if (!res.ok) return res;
    if (!res.pack) {
      return { ok: false, status: 500, error: 'Malformed pack response from Arena server.' };
    }
    return { ok: true, pack: res.pack };
  }

  public async publishLivePack(
    adminKey: string,
    packId: string,
    publish: boolean
  ): Promise<LiveCardApiResult<{ pack: LiveCardPackSummary; updatedCards: number }>> {
    const res = await this.adminRequest<{ pack?: LiveCardPackSummary; updatedCards?: number }>(
      `/api/admin/live-cards/packs/${encodeURIComponent(packId)}/publish`,
      adminKey,
      {
        method: 'POST',
        body: JSON.stringify({ publish }),
      }
    );
    if (!res.ok) return res;
    if (!res.pack) {
      return { ok: false, status: 500, error: 'Malformed pack publish response.' };
    }
    return { ok: true, pack: res.pack, updatedCards: Number(res.updatedCards) || 0 };
  }

  public async deleteLivePack(
    adminKey: string,
    packId: string
  ): Promise<LiveCardApiResult<unknown>> {
    const res = await this.adminRequest<Record<string, unknown>>(
      `/api/admin/live-cards/packs/${encodeURIComponent(packId)}`,
      adminKey,
      { method: 'DELETE' }
    );
    if (!res.ok) return res;
    return { ok: true };
  }

  public async publishLiveCard(
    adminKey: string,
    payload: {
      definition: PlayableCardDefinition;
      packId?: string | null;
      status?: 'DRAFT' | 'PUBLISHED';
      frontImageBase64?: string;
      frontContentType?: string;
      backImageBase64?: string;
      backContentType?: string;
    }
  ): Promise<LiveCardApiResult<{ card: LiveCardRecord }>> {
    const res = await this.adminRequest<{ card?: LiveCardRecord }>(
      '/api/admin/live-cards/cards',
      adminKey,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    if (!res.ok) return res;
    if (!res.card) {
      return { ok: false, status: 500, error: 'Malformed card response from Arena server.' };
    }
    return { ok: true, card: normalizeLiveCardRecord(res.card) };
  }

  public async setLiveCardStatus(
    adminKey: string,
    cardId: string,
    payload: { status?: 'DRAFT' | 'PUBLISHED'; packId?: string | null }
  ): Promise<LiveCardApiResult<{ card: LiveCardRecord }>> {
    const res = await this.adminRequest<{ card?: LiveCardRecord }>(
      `/api/admin/live-cards/cards/${encodeURIComponent(cardId)}/status`,
      adminKey,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    if (!res.ok) return res;
    if (!res.card) {
      return { ok: false, status: 500, error: 'Malformed card status response.' };
    }
    return { ok: true, card: normalizeLiveCardRecord(res.card) };
  }

  public async deleteLiveCard(
    adminKey: string,
    cardId: string
  ): Promise<LiveCardApiResult<unknown>> {
    const res = await this.adminRequest<Record<string, unknown>>(
      `/api/admin/live-cards/cards/${encodeURIComponent(cardId)}`,
      adminKey,
      { method: 'DELETE' }
    );
    if (!res.ok) return res;
    return { ok: true };
  }
}

export const liveCardClient = new LiveCardClient();
