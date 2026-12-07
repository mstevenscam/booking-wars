/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Imported Card Artwork Positioning & Clamping Engine
 * 
 * Provides pure mathematical calculations for:
 * - 1:1 Drag-to-pan tracking
 * - Aspect-ratio aware clamping (prevents empty space from showing in frame)
 * - Safe zoom bounds (100% to 300%)
 * - Consistent CSS transform generation across Hand, Battlefield, Collection, and Inspector
 */

import React from 'react';
import { CardArtworkPositioning } from './types';

export const MIN_ARTWORK_ZOOM = 1.0; // 100% (fill/cover)
export const MAX_ARTWORK_ZOOM = 3.0; // 300%
export const DEFAULT_FRAME_ASPECT_RATIO = 1.35; // Standard CCG artwork window ratio (~4:3 landscape aperture)

export const DEFAULT_ARTWORK_POSITIONING: CardArtworkPositioning = {
  panX: 0,
  panY: 0,
  zoom: 1.0,
};

export interface PanBounds {
  minPanX: number;
  maxPanX: number;
  minPanY: number;
  maxPanY: number;
}

/**
 * Calculates the exact pan limits that guarantee zero empty space
 * appears inside the card artwork frame.
 * 
 * Math principle:
 * When an image with aspect ratio AR_img is displayed with `object-fit: cover`
 * inside a frame with aspect ratio AR_frame, at zoom scale S >= 1:
 * - If AR_img >= AR_frame (wider than frame):
 *     width coverage Cx = S * (AR_img / AR_frame)
 *     height coverage Cy = S
 * - If AR_img < AR_frame (taller than frame):
 *     width coverage Cx = S
 *     height coverage Cy = S * (AR_frame / AR_img)
 * 
 * Since the image box is scaled by S and centered in the frame, the maximum
 * translation in either direction before an edge reaches the frame boundary is:
 *   maxPan = (Coverage - 1) * 50%
 */
export function calculateAllowedPanBounds(
  imageAspectRatio: number,
  frameAspectRatio: number = DEFAULT_FRAME_ASPECT_RATIO,
  zoom: number = 1.0
): PanBounds {
  const safeZoom = Math.min(MAX_ARTWORK_ZOOM, Math.max(MIN_ARTWORK_ZOOM, Number(zoom) || 1.0));
  const imageRatio = imageAspectRatio > 0 ? imageAspectRatio : 1.0;
  const frameRatio = frameAspectRatio > 0 ? frameAspectRatio : 1.0;

  let coverageX: number;
  let coverageY: number;

  if (imageRatio >= frameRatio) {
    coverageX = safeZoom * (imageRatio / frameRatio);
    coverageY = safeZoom;
  } else {
    coverageX = safeZoom;
    coverageY = safeZoom * (frameRatio / imageRatio);
  }

  const normalizeZero = (n: number) => (Math.abs(n) < 0.0001 ? 0 : Math.round(n * 100) / 100);

  const maxPanX = Math.max(0, (coverageX - 1) * 50);
  const minPanX = -maxPanX;
  const maxPanY = Math.max(0, (coverageY - 1) * 50);
  const minPanY = -maxPanY;

  return {
    minPanX: normalizeZero(minPanX),
    maxPanX: normalizeZero(maxPanX),
    minPanY: normalizeZero(minPanY),
    maxPanY: normalizeZero(maxPanY),
  };
}

/**
 * Clamps artwork positioning to enforce zoom limits and eliminate empty space.
 */
export function clampArtworkPositioning(
  positioning: Partial<CardArtworkPositioning> | null | undefined,
  imageAspectRatio: number,
  frameAspectRatio: number = DEFAULT_FRAME_ASPECT_RATIO
): CardArtworkPositioning {
  if (!positioning) {
    return { ...DEFAULT_ARTWORK_POSITIONING };
  }

  const normalizeZero = (n: number) => (Math.abs(n) < 0.0001 ? 0 : Math.round(n * 100) / 100);
  const rawZoom = typeof positioning.zoom === 'number' ? positioning.zoom : 1.0;
  const zoom = Math.min(MAX_ARTWORK_ZOOM, Math.max(MIN_ARTWORK_ZOOM, rawZoom));

  const { minPanX, maxPanX, minPanY, maxPanY } = calculateAllowedPanBounds(
    imageAspectRatio,
    frameAspectRatio,
    zoom
  );

  const rawPanX = typeof positioning.panX === 'number' ? positioning.panX : 0;
  const rawPanY = typeof positioning.panY === 'number' ? positioning.panY : 0;

  const panX = Math.min(maxPanX, Math.max(minPanX, rawPanX));
  const panY = Math.min(maxPanY, Math.max(minPanY, rawPanY));

  return {
    panX: normalizeZero(panX),
    panY: normalizeZero(panY),
    zoom: normalizeZero(zoom),
  };
}

/**
 * Generates the unified React CSSProperties for rendering the image element.
 * Safe across all card views (CardView, BoardMinionTile, Inspector, Hand, Collection).
 */
export function getArtworkTransformStyle(
  positioning?: CardArtworkPositioning | null
): React.CSSProperties {
  if (!positioning) {
    return {
      transform: 'scale(1)',
      transformOrigin: 'center center',
    };
  }

  const panX = Number(positioning.panX) || 0;
  const panY = Number(positioning.panY) || 0;
  const zoom = Number(positioning.zoom) || 1.0;

  return {
    transform: `translate(${panX}%, ${panY}%) scale(${zoom})`,
    transformOrigin: 'center center',
  };
}

/**
 * Computes unclipped absolute CSS positioning (`width`, `height`, `left`, `top`)
 * inside an `overflow-hidden` card aperture so portrait or non-matching scans
 * are positioned identically to `ArtworkPositionEditorModal`'s crop window without
 * CSS `object-cover` clipping the image box before transforms run.
 */
export function computeUnclippedCropStyle(
  positioning: CardArtworkPositioning,
  imageAspectRatio: number,
  frameAspectRatio: number = DEFAULT_FRAME_ASPECT_RATIO
): React.CSSProperties {
  const safeZoom = Math.min(MAX_ARTWORK_ZOOM, Math.max(MIN_ARTWORK_ZOOM, Number(positioning.zoom) || 1.0));
  const imageRatio = imageAspectRatio > 0 ? imageAspectRatio : 1.0;
  const frameRatio = frameAspectRatio > 0 ? frameAspectRatio : DEFAULT_FRAME_ASPECT_RATIO;

  const coverageX = imageRatio >= frameRatio ? safeZoom * (imageRatio / frameRatio) : safeZoom;
  const coverageY = imageRatio >= frameRatio ? safeZoom : safeZoom * (frameRatio / imageRatio);

  const widthFrac = Math.min(1, 1 / coverageX);
  const heightFrac = Math.min(1, 1 / coverageY);

  const panX = Number(positioning.panX) || 0;
  const panY = Number(positioning.panY) || 0;

  const centerXFrac = 0.5 - (panX / 100) / coverageX;
  const centerYFrac = 0.5 - (panY / 100) / coverageY;

  const leftFrac = Math.max(0, Math.min(1 - widthFrac, centerXFrac - widthFrac / 2));
  const topFrac = Math.max(0, Math.min(1 - heightFrac, centerYFrac - heightFrac / 2));

  const widthPct = Math.round((100 / Math.max(0.01, widthFrac)) * 100) / 100;
  const heightPct = Math.round((100 / Math.max(0.01, heightFrac)) * 100) / 100;
  const leftPct = Math.round(-(leftFrac / Math.max(0.01, widthFrac)) * 10000) / 100;
  const topPct = Math.round(-(topFrac / Math.max(0.01, heightFrac)) * 10000) / 100;

  return {
    position: 'absolute',
    maxWidth: 'none',
    maxHeight: 'none',
    width: `${widthPct}%`,
    height: `${heightPct}%`,
    left: `${leftPct}%`,
    top: `${topPct}%`,
  };
}
