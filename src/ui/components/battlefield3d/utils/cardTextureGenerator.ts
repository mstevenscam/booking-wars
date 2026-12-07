/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * 3D Minion & Equipment Procedural Canvas Texture Generator
 *
 * Generates high-resolution PBR canvas textures for 3D minion pedestals
 * and equipment attachments, integrating official card artwork scans,
 * department color coding, and high-contrast stat badges.
 */

import * as THREE from 'three';
import { GameViewCard, AttachedEquipmentView, Department } from '../../../types';
import { resolveCardArtwork } from '../../../archive/cardArtworkRegistry';

// In-memory image and texture cache to prevent duplicate canvas allocations
const imageElementCache = new Map<string, HTMLImageElement>();
const equipmentTextureCache = new Map<string, THREE.CanvasTexture>();

// Bounded LRU limits (Map preserves insertion order; re-insert on hit = most recent)
export const MAX_EQUIPMENT_TEXTURES = 64;
export const MAX_IMAGE_ELEMENTS = 128;

/** Evict oldest entries beyond the limit (disposing GPU textures where applicable). */
function evictOldest<V>(map: Map<string, V>, max: number, onEvict?: (v: V) => void): void {
  while (map.size > max) {
    const oldestKey = map.keys().next().value as string | undefined;
    if (oldestKey === undefined) break;
    const v = map.get(oldestKey)!;
    map.delete(oldestKey);
    onEvict?.(v);
  }
}

/**
 * Disposes every cached minion/equipment texture and clears image caches.
 * Call on match teardown / 3D arena unmount.
 */
export function disposeAllCardTextures(): void {
  minionTextureCache.forEach((e) => e.texture.dispose());
  minionTextureCache.clear();
  equipmentTextureCache.forEach((t) => t.dispose());
  equipmentTextureCache.clear();
  imageElementCache.clear();
}

/** Diagnostic cache sizes (used by regression tests). */
export function getTextureCacheSizes(): { minion: number; equipment: number; images: number } {
  return {
    minion: minionTextureCache.size,
    equipment: equipmentTextureCache.size,
    images: imageElementCache.size,
  };
}

interface CachedMinionTextureEntry {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  lastSignature: string;
}

const minionTextureCache = new Map<string, CachedMinionTextureEntry>();

/**
 * Disposes a cached minion CanvasTexture and removes its persistent canvas entry.
 */
export function disposeMinionTexture(cardId: string): void {
  const entry = minionTextureCache.get(cardId);
  if (entry) {
    entry.texture.dispose();
    minionTextureCache.delete(cardId);
  }
}

function getDepartmentColors(dept?: Department): { bg: string; border: string; accent: string } {
  switch (dept) {
    case 'TECH':
      return { bg: '#083344', border: '#06b6d4', accent: '#38bdf8' }; // Cyan / Student
    case 'ADMIN':
      return { bg: '#451a03', border: '#f59e0b', accent: '#fbbf24' }; // Amber / Tech
    case 'FACILITIES':
      return { bg: '#4c0519', border: '#e11d48', accent: '#f43f5e' }; // Rose / Anti Workstudy
    case 'BOOKING':
    case 'CHAOS':
      return { bg: '#3b0764', border: '#a855f7', accent: '#c084fc' }; // Purple / CHAOS
    default:
      return { bg: '#1e293b', border: '#94a3b8', accent: '#cbd5e1' }; // Slate / 1/1
  }
}

/**
 * Generates or retrieves a cached CanvasTexture for a deployed character minion.
 * Keyed by card.id: reuses a single persistent 512x768 canvas per minion and
 * redraws in place when stats or status flags change.
 */
export function getMinionCanvasTexture(card: GameViewCard, isPlayer: boolean): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') {
    return null; // Node / SSR testing fallback
  }

  const attack = card.attack ?? card.efficiency ?? 0;
  const health = card.health ?? card.stamina ?? 0;
  const buffer = card.staminaBuffer ?? card.healthBuffer ?? 0;
  const eqCount = card.equipmentItems?.length || card.attachments?.length || 0;
  const artUrl = resolveCardArtwork(card.templateId || card.id, card.imageUrl);
  const signature = `${card.id}_${card.name}_${card.department}_${isPlayer}_${card.shiftCost}_${attack}_${health}_${buffer}_${Boolean(card.isExhausted)}_${Boolean(card.isGuard)}_${Boolean(card.isSilenced)}_${Boolean(card.hasFirstDamageShield)}_${eqCount}_${artUrl || ''}`;

  let entry = minionTextureCache.get(card.id);
  if (entry && entry.lastSignature === signature) {
    return entry.texture;
  }

  if (!entry) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 768;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    entry = {
      canvas,
      ctx,
      texture,
      lastSignature: signature,
    };
    minionTextureCache.set(card.id, entry);
  } else {
    entry.lastSignature = signature;
  }

  const { ctx, texture } = entry;
  const colors = getDepartmentColors(card.department);

  const drawMinion = (img?: HTMLImageElement) => {
    ctx.clearRect(0, 0, 512, 768);

    // 1. Dark Card Body Base with Department Vignette
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 768);
    bgGrad.addColorStop(0, colors.bg);
    bgGrad.addColorStop(0.6, '#0f172a');
    bgGrad.addColorStop(1, '#020617');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 768);

    // 2. Outer Ornate Brass Frame
    ctx.lineWidth = 14;
    ctx.strokeStyle = isPlayer ? '#d97706' : '#991b1b'; // Player warm amber / Opponent crimson
    ctx.strokeRect(7, 7, 498, 754);

    ctx.lineWidth = 4;
    ctx.strokeStyle = colors.border;
    ctx.strokeRect(18, 18, 476, 732);

    // 3. Central Artwork Frame (440x420)
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(36, 40, 440, 430, 16);
    ctx.clip();

    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, 36, 40, 440, 430);
    } else {
      // High-Fidelity Procedural Fallback Shield
      const artGrad = ctx.createRadialGradient(256, 255, 30, 256, 255, 230);
      artGrad.addColorStop(0, colors.accent);
      artGrad.addColorStop(1, colors.bg);
      ctx.fillStyle = artGrad;
      ctx.fillRect(36, 40, 440, 430);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.beginPath();
      ctx.arc(256, 255, 120, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 72px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(card.name.slice(0, 2).toUpperCase(), 256, 255);
    }
    ctx.restore();

    // Inner Artwork Border
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#f59e0b';
    ctx.strokeRect(36, 40, 440, 430);

    // 4. Character Name Ribbon (Over lower artwork section)
    ctx.fillStyle = 'rgba(2, 6, 23, 0.92)';
    ctx.fillRect(36, 480, 440, 72);
    ctx.lineWidth = 3;
    ctx.strokeStyle = colors.border;
    ctx.strokeRect(36, 480, 440, 72);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(card.name, 256, 516, 410);

    // 5. Shift Cost Crystal Badge (Top Left Corner)
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.arc(60, 60, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 36px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(card.shiftCost ?? 1), 60, 62);

    // 6. Guard / Silenced / Exhausted Status Banners
    if (card.isGuard) {
      ctx.fillStyle = 'rgba(180, 83, 9, 0.95)';
      ctx.fillRect(156, 14, 200, 38);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fcd34d';
      ctx.strokeRect(156, 14, 200, 38);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 18px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🛡 GUARD', 256, 33);
    }

    if (card.isSilenced) {
      ctx.fillStyle = 'rgba(30, 41, 59, 0.92)';
      ctx.fillRect(140, 200, 232, 54);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#64748b';
      ctx.strokeRect(140, 200, 232, 54);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '900 24px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⛓ SILENCED', 256, 227);
    }

    if (card.hasFirstDamageShield) {
      ctx.fillStyle = 'rgba(120, 53, 15, 0.92)';
      ctx.fillRect(16, 104, 108, 34);
      ctx.strokeStyle = '#fcd34d';
      ctx.lineWidth = 2;
      ctx.strokeRect(16, 104, 108, 34);
      ctx.fillStyle = '#fef3c7';
      ctx.font = '900 16px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🛡 SHIELD', 70, 121);
    }

    if (card.isExhausted) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(326, 48, 72, 40);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.strokeRect(326, 48, 72, 40);
      ctx.fillStyle = '#fbbf24';
      ctx.font = '900 20px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('💤', 362, 68);
    }

    // 7. Equipment Count Indicator (Top Right)
    if (eqCount > 0) {
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.arc(450, 60, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fbbf24';
      ctx.stroke();

      ctx.fillStyle = '#fef3c7';
      ctx.font = '900 22px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`⚙${eqCount}`, 450, 62);
    }

    // 8. Attack Stat Medallion (Bottom Left, 100x100)
    ctx.save();
    ctx.fillStyle = '#b91c1c'; // Crimson
    ctx.beginPath();
    ctx.arc(88, 660, 64, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#f59e0b'; // Gold trim
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 68px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(attack), 88, 664);

    ctx.fillStyle = '#fef08a';
    ctx.font = '900 16px monospace';
    ctx.fillText('ATK', 88, 712);
    ctx.restore();

    // 9. Health Stat Medallion (Bottom Right, 100x100)
    ctx.save();
    ctx.fillStyle = '#15803d'; // Emerald
    ctx.beginPath();
    ctx.arc(424, 660, 64, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#f59e0b'; // Gold trim
    ctx.stroke();

    // Option A Stamina Buffer Ring Halo
    if (buffer > 0) {
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#06b6d4'; // Cyan glowing buffer
      ctx.beginPath();
      ctx.arc(424, 660, 74, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#06b6d4';
      ctx.font = '900 16px monospace';
      ctx.fillText(`+${buffer} BUF`, 424, 600);
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 68px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(health), 424, 664);

    ctx.fillStyle = '#bbf7d0';
    ctx.font = '900 16px monospace';
    ctx.fillText('HP', 424, 712);
    ctx.restore();

    texture.needsUpdate = true;
  };

  // Initial render (fallback or cached)
  drawMinion();

  // Load actual artwork scan asynchronously (guard against post-dispose redraw)
  if (artUrl) {
    const drawIfStillCached = (loadedImg: HTMLImageElement) => {
      if (minionTextureCache.get(card.id) === entry) {
        drawMinion(loadedImg);
      }
    };
    if (imageElementCache.has(artUrl)) {
      const cachedImg = imageElementCache.get(artUrl)!;
      if (cachedImg.complete) {
        drawIfStillCached(cachedImg);
      } else {
        cachedImg.addEventListener('load', () => drawIfStillCached(cachedImg), { once: true });
      }
    } else {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = artUrl;
      imageElementCache.set(artUrl, img);
      evictOldest(imageElementCache, MAX_IMAGE_ELEMENTS);
      img.addEventListener('load', () => drawIfStillCached(img), { once: true });
    }
  }

  return texture;
}

/**
 * Generates or retrieves a circular CanvasTexture for equipment attached to minion flanks.
 */
export function getEquipmentCanvasTexture(item: AttachedEquipmentView): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') {
    return null;
  }

  const cacheKey = `eq_${item.id}_${item.name}_${item.attackBonus || 0}_${item.healthBonus || 0}`;
  if (equipmentTextureCache.has(cacheKey)) {
    const hit = equipmentTextureCache.get(cacheKey)!;
    equipmentTextureCache.delete(cacheKey); // refresh LRU recency
    equipmentTextureCache.set(cacheKey, hit);
    return hit;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  equipmentTextureCache.set(cacheKey, texture);
  evictOldest(equipmentTextureCache, MAX_EQUIPMENT_TEXTURES, (t) => t.dispose());

  const drawBadge = (img?: HTMLImageElement) => {
    ctx.clearRect(0, 0, 256, 256);

    // Circular base
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(128, 128, 120, 0, Math.PI * 2);
    ctx.fill();

    // Metallic Brass Bezel
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#f59e0b';
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.arc(128, 128, 108, 0, Math.PI * 2);
    ctx.clip();

    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, 20, 20, 216, 216);
    } else {
      ctx.fillStyle = '#451a03';
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = '#fef3c7';
      ctx.font = '900 64px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚙', 128, 120);
    }
    ctx.restore();

    // Stat banner if bonus present
    const atk = item.attackBonus || 0;
    const hp = item.healthBonus || 0;
    if (atk > 0 || hp > 0) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.fillRect(40, 180, 176, 48);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.strokeRect(40, 180, 176, 48);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 24px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`+${atk}/+${hp}`, 128, 204);
    }

    texture.needsUpdate = true;
  };

  drawBadge();

  if (item.imageUrl) {
    const drawBadgeIfStillCached = (loadedImg: HTMLImageElement) => {
      if (equipmentTextureCache.get(cacheKey) === texture) {
        drawBadge(loadedImg);
      }
    };
    if (imageElementCache.has(item.imageUrl)) {
      const cached = imageElementCache.get(item.imageUrl)!;
      if (cached.complete) drawBadgeIfStillCached(cached);
      else cached.addEventListener('load', () => drawBadgeIfStillCached(cached), { once: true });
    } else {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = item.imageUrl;
      imageElementCache.set(item.imageUrl, img);
      evictOldest(imageElementCache, MAX_IMAGE_ELEMENTS);
      img.addEventListener('load', () => drawBadgeIfStillCached(img), { once: true });
    }
  }

  return texture;
}
