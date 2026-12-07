/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Card Artwork Manager (Stage 3A: Application-Level Artwork Lifecycle & Lease Manager)
 * 
 * Strict Reliability Guarantees:
 * 1. Resolves original image Blobs from IndexedDB archiveStorage without re-encoding or mutating bytes.
 * 2. Allocates transient browser object URLs (URL.createObjectURL) on demand.
 * 3. Prevents duplicate object URL allocations via lease-based reference counting.
 * 4. Protects active consumers: one consumer releasing a lease does NOT revoke a URL actively used by another consumer.
 * 5. Supports independent resolution of FRONT and BACK card scans.
 * 6. Graceful failure on missing records or missing binaries (returns null without throwing).
 * 7. Object URLs are strictly transient in-memory handles: NEVER saved to IndexedDB or localStorage.
 */

import { archiveStorage, ArchiveStorage } from './storage';
import { resolvePermanentImportedArtwork } from '../permanentImportedPack';

export interface ArtworkLease {
  cacheKey: string;
  archiveId: string;
  side: 'FRONT' | 'BACK';
  url: string;
  refCount: number;
  blobSize: number;
  mimeType: string;
  createdAt: number;
  lastAccessedAt: number;
}

interface InFlightAcquisition {
  promise: Promise<string | null>;
  waiters: number;
}

export class CardArtworkManager {
  private leases = new Map<string, ArtworkLease>();
  private inFlight = new Map<string, InFlightAcquisition>();
  private storage: ArchiveStorage;
  private readonly isDefaultStorage: boolean;

  constructor(customStorage?: ArchiveStorage) {
    this.storage = customStorage || archiveStorage;
    this.isDefaultStorage = !customStorage || customStorage === archiveStorage;
  }

  /**
   * Generates a deterministic cache key for an archive scan and side.
   */
  public static getCacheKey(archiveId: string, side: 'FRONT' | 'BACK' = 'FRONT'): string {
    return `${archiveId}::${side.toUpperCase()}`;
  }

  /**
   * Acquires a lease on an artwork object URL.
   * If a URL is already cached, increments its refCount and returns the existing URL.
   * If an acquisition is currently in-flight for the same scan, coordinates all concurrent
   * callers to share the single URL and properly accounts for each in reference counting.
   * If not cached or in-flight, fetches original binary blob from archiveStorage, calls
   * URL.createObjectURL, caches with refCount matching all awaiting consumers, and returns the URL.
   * If binary is missing, cleans up in-flight state and returns null safely without throwing,
   * allowing subsequent calls to retry.
   */
  public async acquireArtworkUrl(
    archiveId: string,
    side: 'FRONT' | 'BACK' = 'FRONT'
  ): Promise<string | null> {
    if (!archiveId || typeof archiveId !== 'string') return null;

    if (this.isDefaultStorage) {
      const permanentUrl = resolvePermanentImportedArtwork(archiveId, side);
      if (permanentUrl) {
        return permanentUrl;
      }
    }

    const cacheKey = CardArtworkManager.getCacheKey(archiveId, side);

    // 1. Synchronous hit on active lease
    const existing = this.leases.get(cacheKey);
    if (existing) {
      existing.refCount += 1;
      existing.lastAccessedAt = Date.now();
      return existing.url;
    }

    // 2. Acquisition already in-flight: join in-flight request
    const inFlight = this.inFlight.get(cacheKey);
    if (inFlight) {
      inFlight.waiters += 1;
      return inFlight.promise;
    }

    // 3. Initiate new in-flight acquisition
    const inFlightEntry: InFlightAcquisition = {
      promise: Promise.resolve(null),
      waiters: 1,
    };

    inFlightEntry.promise = (async () => {
      try {
        const blob = await this.storage.getArchiveBinaryForSide(archiveId, side);
        if (!blob) {
          return resolvePermanentImportedArtwork(archiveId, side);
        }

        const url = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(blob)
          : `blob:mock-url/${cacheKey}`;

        // Initialize lease with refCount accounting for all consumers who arrived during fetch
        const lease: ArtworkLease = {
          cacheKey,
          archiveId,
          side,
          url,
          refCount: inFlightEntry.waiters,
          blobSize: blob.size,
          mimeType: blob.type,
          createdAt: Date.now(),
          lastAccessedAt: Date.now(),
        };

        this.leases.set(cacheKey, lease);
        return url;
      } catch {
        return null;
      } finally {
        this.inFlight.delete(cacheKey);
      }
    })();

    this.inFlight.set(cacheKey, inFlightEntry);
    return inFlightEntry.promise;
  }

  /**
   * Releases a lease on an artwork object URL.
   * Decrements refCount. When refCount drops to 0 or below, revokes the object URL
   * via URL.revokeObjectURL and removes the lease from the cache.
   */
  public releaseArtworkUrl(archiveId: string, side: 'FRONT' | 'BACK' = 'FRONT'): void {
    if (!archiveId) return;
    const cacheKey = CardArtworkManager.getCacheKey(archiveId, side);
    const lease = this.leases.get(cacheKey);
    if (!lease) return;

    lease.refCount -= 1;
    if (lease.refCount <= 0) {
      this.revokeLease(lease);
      this.leases.delete(cacheKey);
    }
  }

  /**
   * Retrieves an already cached URL synchronously without creating a new lease.
   */
  public getExistingUrl(archiveId: string, side: 'FRONT' | 'BACK' = 'FRONT'): string | null {
    if (!archiveId) return null;
    const cacheKey = CardArtworkManager.getCacheKey(archiveId, side);
    return this.leases.get(cacheKey)?.url || null;
  }

  /**
   * Returns current active lease count (refCount) for a given artwork key.
   */
  public getActiveLeaseCount(archiveId: string, side: 'FRONT' | 'BACK' = 'FRONT'): number {
    if (!archiveId) return 0;
    const cacheKey = CardArtworkManager.getCacheKey(archiveId, side);
    return this.leases.get(cacheKey)?.refCount || 0;
  }

  /**
   * Returns total count of unique object URLs currently allocated in memory.
   */
  public getTrackedUrlCount(): number {
    return this.leases.size;
  }

  /**
   * Preloads both FRONT and BACK artwork for a physical card scan record.
   */
  public async preloadCardArtwork(
    archiveId: string
  ): Promise<{ frontUrl: string | null; backUrl: string | null }> {
    const [frontUrl, backUrl] = await Promise.all([
      this.acquireArtworkUrl(archiveId, 'FRONT'),
      this.acquireArtworkUrl(archiveId, 'BACK'),
    ]);
    return { frontUrl, backUrl };
  }

  /**
   * Complete application teardown / reset: revokes all allocated object URLs
   * and clears the lease registry completely.
   */
  public revokeAll(): void {
    for (const lease of this.leases.values()) {
      this.revokeLease(lease);
    }
    this.leases.clear();
    this.inFlight.clear();
  }

  private revokeLease(lease: ArtworkLease): void {
    try {
      if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(lease.url);
      }
    } catch {
      // Ignore URL revocation errors during teardown
    }
  }
}

// Global artwork manager singleton
export const cardArtworkManager = new CardArtworkManager();
