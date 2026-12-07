/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase AP-2 — Interactive Imported Card Artwork Positioning & Crop Editor Modal
 *
 * Features:
 * - Dual-pane composition workspace:
 *     1. Full Original Image Stage (shows 100% of the uncropped original scan with
 *        an illuminated live crop-window overlay matching the card aperture).
 *     2. Accurate Live Card Crop Preview (aspect-[16/10] aperture matching CardView's
 *        `.ccg-artwork-window` with identical `object-cover` + `getArtworkTransformStyle`).
 * - 1:1 Click-and-drag panning (mouse and touch support) on both stages
 * - Mouse wheel and trackpad zooming with smooth increments (100% to 300%)
 * - Responsive zoom slider with percentage badge, +/-15% buttons, Centre Image, Reset Default
 * - Preserves exact `{ panX, panY, zoom }` coordinate contract and never mutates original binaries
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Crosshair,
  Move,
  Check,
  Info,
  Maximize2,
} from 'lucide-react';
import { CardArtworkPositioning } from './types';
import {
  MIN_ARTWORK_ZOOM,
  MAX_ARTWORK_ZOOM,
  DEFAULT_ARTWORK_POSITIONING,
  calculateAllowedPanBounds,
  clampArtworkPositioning,
  getArtworkTransformStyle,
} from './artworkPositioning';

/**
 * Standard CardView `.ccg-artwork-window` aperture ratio (~200px wide x 112px tall = 1.60).
 */
export const CARD_VIEW_APERTURE_RATIO = 1.6;

export interface CropOverlayRect {
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
}

/**
 * Computes the exact percentage rectangle of the full original image that will be
 * visible inside the CardView artwork aperture for a given `{ panX, panY, zoom }`.
 */
export function computeCropOverlayRect(
  imageAspectRatio: number,
  frameAspectRatio: number,
  positioning: CardArtworkPositioning
): CropOverlayRect {
  const safeZoom = Math.min(MAX_ARTWORK_ZOOM, Math.max(MIN_ARTWORK_ZOOM, Number(positioning.zoom) || 1.0));
  const imageRatio = imageAspectRatio > 0 ? imageAspectRatio : 1.0;
  const frameRatio = frameAspectRatio > 0 ? frameAspectRatio : CARD_VIEW_APERTURE_RATIO;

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

  return {
    leftPct: Math.round(leftFrac * 10000) / 100,
    topPct: Math.round(topFrac * 10000) / 100,
    widthPct: Math.round(widthFrac * 10000) / 100,
    heightPct: Math.round(heightFrac * 10000) / 100,
  };
}

interface ArtworkPositionEditorModalProps {
  isOpen: boolean;
  imageUrl: string;
  cardName: string;
  initialPositioning?: CardArtworkPositioning | null;
  onApply: (positioning: CardArtworkPositioning) => void;
  onClose: () => void;
}

export const ArtworkPositionEditorModal: React.FC<ArtworkPositionEditorModalProps> = ({
  isOpen,
  imageUrl,
  cardName,
  initialPositioning,
  onApply,
  onClose,
}) => {
  const [positioning, setPositioning] = useState<CardArtworkPositioning>(
    initialPositioning ? { ...initialPositioning } : { ...DEFAULT_ARTWORK_POSITIONING }
  );

  const [imageAspectRatio, setImageAspectRatio] = useState<number>(0.72);
  const [frameAspectRatio, setFrameAspectRatio] = useState<number>(CARD_VIEW_APERTURE_RATIO);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  const previewFrameRef = useRef<HTMLDivElement>(null);
  const fullStageWrapperRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef<boolean>(false);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    startPanX: number;
    startPanY: number;
    source: 'preview' | 'full';
  }>({
    clientX: 0,
    clientY: 0,
    startPanX: 0,
    startPanY: 0,
    source: 'preview',
  });

  // Restore saved initialPositioning verbatim only when modal transitions open (false -> true)
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      const initial = initialPositioning
        ? { ...initialPositioning }
        : { ...DEFAULT_ARTWORK_POSITIONING };
      setPositioning(initial);
      setIsDragging(false);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialPositioning]);

  // Measure actual CardView-matched preview aperture on mount and resize
  const measureFrame = useCallback((): number => {
    if (previewFrameRef.current) {
      const rect = previewFrameRef.current.getBoundingClientRect();
      if (rect.height > 0 && rect.width > 0) {
        const ratio = rect.width / rect.height;
        setFrameAspectRatio(ratio);
        return ratio;
      }
    }
    return frameAspectRatio;
  }, [frameAspectRatio]);

  useEffect(() => {
    if (isOpen) {
      measureFrame();
      window.addEventListener('resize', measureFrame);
      return () => window.removeEventListener('resize', measureFrame);
    }
  }, [isOpen, measureFrame]);

  // Read full natural dimensions of the original uncropped image without altering saved positioning
  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      const ratio = img.naturalWidth / img.naturalHeight;
      setImageAspectRatio(ratio);
      const measuredFrameRatio = measureFrame();
      // Only clamp if no initialPositioning was provided; preserve existing saved positions verbatim on open
      if (!initialPositioning) {
        setPositioning((prev) => clampArtworkPositioning(prev, ratio, measuredFrameRatio));
      }
    }
  };

  // Zoom manipulation helper
  const updateZoom = (targetZoom: number) => {
    const measuredFrameRatio = measureFrame();
    setPositioning((prev) =>
      clampArtworkPositioning(
        { ...prev, zoom: targetZoom },
        imageAspectRatio,
        measuredFrameRatio
      )
    );
  };

  // Drag interaction handlers (Mouse)
  const startDrag = (clientX: number, clientY: number, source: 'preview' | 'full') => {
    setIsDragging(true);
    dragStartRef.current = {
      clientX,
      clientY,
      startPanX: positioning.panX,
      startPanY: positioning.panY,
      source,
    };
  };

  const handlePreviewMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    startDrag(e.clientX, e.clientY, 'preview');
  };

  const handleFullStageMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    startDrag(e.clientX, e.clientY, 'full');
  };

  const applyDragDelta = useCallback(
    (clientX: number, clientY: number) => {
      const rawDeltaX = clientX - dragStartRef.current.clientX;
      const rawDeltaY = clientY - dragStartRef.current.clientY;

      let deltaPanX = 0;
      let deltaPanY = 0;

      if (dragStartRef.current.source === 'full' && fullStageWrapperRef.current) {
        const fullRect = fullStageWrapperRef.current.getBoundingClientRect();
        if (fullRect.width <= 0 || fullRect.height <= 0) return;
        const safeZoom = Math.min(MAX_ARTWORK_ZOOM, Math.max(MIN_ARTWORK_ZOOM, positioning.zoom));
        const imgRatio = imageAspectRatio > 0 ? imageAspectRatio : 1.0;
        const frmRatio = frameAspectRatio > 0 ? frameAspectRatio : CARD_VIEW_APERTURE_RATIO;
        const coverageX = imgRatio >= frmRatio ? safeZoom * (imgRatio / frmRatio) : safeZoom;
        const coverageY = imgRatio >= frmRatio ? safeZoom : safeZoom * (frmRatio / imgRatio);
        deltaPanX = -(rawDeltaX / fullRect.width) * coverageX * 100;
        deltaPanY = -(rawDeltaY / fullRect.height) * coverageY * 100;
      } else if (previewFrameRef.current) {
        const rect = previewFrameRef.current.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        deltaPanX = (rawDeltaX / rect.width) * 100;
        deltaPanY = (rawDeltaY / rect.height) * 100;
      } else {
        return;
      }

      const rawPanX = dragStartRef.current.startPanX + deltaPanX;
      const rawPanY = dragStartRef.current.startPanY + deltaPanY;

      setPositioning((prev) =>
        clampArtworkPositioning(
          { ...prev, panX: rawPanX, panY: rawPanY },
          imageAspectRatio,
          frameAspectRatio
        )
      );
    },
    [imageAspectRatio, frameAspectRatio, positioning.zoom]
  );

  // Global mouse move and up listeners while dragging
  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      applyDragDelta(e.clientX, e.clientY);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, applyDragDelta]);

  // Touch support for mobile / tablets
  const handleTouchStart = (e: React.TouchEvent, source: 'preview' | 'full' = 'preview') => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    startDrag(touch.clientX, touch.clientY, source);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging || e.touches.length !== 1) return;
    const touch = e.touches[0];
    applyDragDelta(touch.clientX, touch.clientY);
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
  };

  // Mouse wheel / trackpad zoom handler
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const zoomDelta = -e.deltaY * 0.002;
    const newZoom = Math.min(MAX_ARTWORK_ZOOM, Math.max(MIN_ARTWORK_ZOOM, positioning.zoom + zoomDelta));
    updateZoom(newZoom);
  };

  // Control action buttons
  const handleCentre = () => {
    const measuredFrameRatio = measureFrame();
    setPositioning((prev) =>
      clampArtworkPositioning(
        { ...prev, panX: 0, panY: 0 },
        imageAspectRatio,
        measuredFrameRatio
      )
    );
  };

  const handleReset = () => {
    setPositioning({ ...DEFAULT_ARTWORK_POSITIONING });
  };

  const handleZoomIn = () => {
    updateZoom(positioning.zoom + 0.15);
  };

  const handleZoomOut = () => {
    updateZoom(positioning.zoom - 0.15);
  };

  const handleApply = () => {
    onApply(positioning);
    onClose();
  };

  if (!isOpen) return null;

  const currentZoomPercent = Math.round(positioning.zoom * 100);
  const panBounds = calculateAllowedPanBounds(imageAspectRatio, frameAspectRatio, positioning.zoom);
  const cropRect = computeCropOverlayRect(imageAspectRatio, frameAspectRatio, positioning);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="artwork-editor-title"
    >
      <div className="absolute inset-0" onClick={onClose} />

      <div className="relative z-10 w-full max-w-4xl bg-slate-900 border-2 border-amber-500/40 rounded-[2rem] shadow-2xl overflow-hidden flex flex-col max-h-[92vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
              <Move className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-black uppercase text-amber-400 tracking-wider block">
                Artwork Composition Editor
              </span>
              <h2
                id="artwork-editor-title"
                className="text-base sm:text-lg font-black text-slate-100 truncate max-w-sm sm:max-w-lg"
              >
                Position &amp; Crop: {cardName}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body: Full Original Image Stage + Live Card Crop Preview + Controls */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {/* Instructions note */}
          <div className="w-full flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 px-1">
            <span className="flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>
                Full uncropped original scan shown on the left. Drag the crop frame or preview, and use the slider or wheel to zoom.
              </span>
            </span>
            <span className="text-slate-500 font-mono text-[10px]">
              Pan: X {Math.round(positioning.panX)}% · Y {Math.round(positioning.panY)}% · Zoom {currentZoomPercent}%
            </span>
          </div>

          {/* Dual-Pane Workspace: Full Original Image (Left) + Exact Card Aperture Preview (Right) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            {/* LEFT: Full Original Uncropped Image + Illuminated Crop Window */}
            <div className="flex flex-col space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1">
                  <Maximize2 className="w-3 h-3" />
                  <span>Full Original Scan (Uncropped)</span>
                </span>
                <span className="text-[10px] font-mono text-slate-500">
                  100% Source Visible
                </span>
              </div>

              <div
                data-testid="full-original-image-stage"
                onMouseDown={handleFullStageMouseDown}
                onTouchStart={(e) => handleTouchStart(e, 'full')}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onWheel={handleWheel}
                className={`relative w-full h-64 sm:h-72 rounded-2xl bg-slate-950 border-2 border-slate-800 flex items-center justify-center p-2 overflow-hidden select-none ${
                  isDragging ? 'cursor-grabbing' : 'cursor-grab'
                }`}
              >
                {/* Aspect-locked inner wrapper matching the full natural original image */}
                <div
                  ref={fullStageWrapperRef}
                  className="relative max-w-full max-h-full flex items-center justify-center overflow-hidden"
                  style={{
                    aspectRatio: `${imageAspectRatio}`,
                    height: imageAspectRatio < 1 ? '100%' : 'auto',
                    width: imageAspectRatio >= 1 ? '100%' : 'auto',
                  }}
                >
                  <img
                    data-testid="full-original-image-img"
                    src={imageUrl}
                    alt={`${cardName} full original`}
                    onLoad={handleImageLoad}
                    draggable={false}
                    className="w-full h-full object-contain pointer-events-none select-none"
                  />

                  {/* Illuminated Crop Aperture Overlay showing exact portion rendered on Card */}
                  <div
                    data-testid="crop-overlay-rect"
                    className="absolute border-2 border-amber-400 pointer-events-none"
                    style={{
                      left: `${cropRect.leftPct}%`,
                      top: `${cropRect.topPct}%`,
                      width: `${cropRect.widthPct}%`,
                      height: `${cropRect.heightPct}%`,
                      boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.65)',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* RIGHT: Accurate Card Aperture Preview (Matches CardView `.ccg-artwork-window`) */}
            <div className="flex flex-col space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-300">
                  Card Artwork Window Preview
                </span>
                <span className="text-[10px] font-mono text-slate-500">
                  Bounds ±{Math.round(panBounds.maxPanX)}% / ±{Math.round(panBounds.maxPanY)}%
                </span>
              </div>

              <div className="relative w-full rounded-2xl p-2.5 bg-gradient-to-b from-slate-950 via-slate-900 to-black border-2 border-slate-700/80 shadow-2xl flex flex-col justify-between">
                {/* Simulated CCG Card Header Bevel */}
                <div className="h-6 w-full rounded-t-xl bg-gradient-to-r from-slate-800 via-slate-700 to-slate-800 border-b border-white/10 flex items-center px-3 justify-between">
                  <span className="text-[9px] font-black uppercase text-amber-300 truncate max-w-[200px]">
                    {cardName}
                  </span>
                  <span className="text-[8px] font-mono text-slate-400">
                    CardView Aperture (1.6:1)
                  </span>
                </div>

                {/* Interactive Image Frame Aperture matching CardView `.ccg-artwork-window` */}
                <div
                  ref={previewFrameRef}
                  data-testid="card-crop-preview-aperture"
                  onMouseDown={handlePreviewMouseDown}
                  onTouchStart={(e) => handleTouchStart(e, 'preview')}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleTouchEnd}
                  onWheel={handleWheel}
                  className={`relative w-full aspect-[16/10] overflow-hidden bg-slate-950 border-y-2 border-slate-950 select-none ${
                    isDragging ? 'cursor-grabbing' : 'cursor-grab'
                  }`}
                  style={{
                    boxShadow: 'inset 0 8px 16px rgba(0,0,0,0.9), inset 0 -8px 16px rgba(0,0,0,0.9)',
                  }}
                >
                  {/* Unclipped full-resolution image positioned identically to crop-overlay-rect */}
                  <img
                    data-testid="card-crop-preview-img"
                    data-transform={getArtworkTransformStyle(positioning).transform}
                    src={imageUrl}
                    alt={cardName}
                    draggable={false}
                    className="absolute max-w-none max-h-none pointer-events-none select-none filter contrast-105"
                    style={{
                      width: `${Math.round((10000 / Math.max(1, cropRect.widthPct)) * 100) / 100}%`,
                      height: `${Math.round((10000 / Math.max(1, cropRect.heightPct)) * 100) / 100}%`,
                      left: `${Math.round(-(cropRect.leftPct / Math.max(1, cropRect.widthPct)) * 10000) / 100}%`,
                      top: `${Math.round(-(cropRect.topPct / Math.max(1, cropRect.heightPct)) * 10000) / 100}%`,
                    }}
                  />

                  {/* Composition Crosshair Overlay */}
                  <div className="absolute inset-0 pointer-events-none border border-white/10">
                    <div className="absolute left-1/3 top-0 bottom-0 w-px border-r border-dashed border-white/15" />
                    <div className="absolute left-2/3 top-0 bottom-0 w-px border-r border-dashed border-white/15" />
                    <div className="absolute top-1/3 left-0 right-0 h-px border-b border-dashed border-white/15" />
                    <div className="absolute top-2/3 left-0 right-0 h-px border-b border-dashed border-white/15" />
                  </div>
                </div>

                {/* Simulated CCG Card Bottom Bevel */}
                <div className="h-5 w-full rounded-b-xl bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 border-t border-white/10 flex items-center px-3 justify-center">
                  <span className="text-[8px] font-bold text-slate-500 uppercase tracking-widest">
                    Card Frame Boundary (Matches CardView)
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Controls Bar */}
          <div className="w-full space-y-3">
            {/* Zoom Slider & Direct Percentage */}
            <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase text-slate-400">
                    Artwork Zoom Scale
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/40 text-[10px] font-mono font-bold">
                    {currentZoomPercent}%
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleZoomOut}
                    disabled={positioning.zoom <= MIN_ARTWORK_ZOOM}
                    className="p-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 disabled:opacity-40 border border-slate-700 transition-colors"
                    title="Zoom Out (-15%)"
                    aria-label="Zoom Out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleZoomIn}
                    disabled={positioning.zoom >= MAX_ARTWORK_ZOOM}
                    className="p-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 disabled:opacity-40 border border-slate-700 transition-colors"
                    title="Zoom In (+15%)"
                    aria-label="Zoom In"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Slider Input */}
              <div className="flex items-center gap-3">
                <span className="text-[10px] font-mono text-slate-500">100%</span>
                <input
                  type="range"
                  min={MIN_ARTWORK_ZOOM}
                  max={MAX_ARTWORK_ZOOM}
                  step={0.01}
                  value={positioning.zoom}
                  onChange={(e) => updateZoom(parseFloat(e.target.value))}
                  className="w-full accent-amber-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
                  aria-label="Zoom scale slider"
                />
                <span className="text-[10px] font-mono text-slate-500">300%</span>
              </div>
            </div>

            {/* Quick Action Alignment Buttons */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={handleCentre}
                className="py-2 px-3 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 flex items-center justify-center gap-1.5 font-bold transition-colors shadow-xs"
                title="Center horizontal and vertical position"
              >
                <Crosshair className="w-3.5 h-3.5 text-amber-400" />
                <span>Centre Image</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="py-2 px-3 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 flex items-center justify-center gap-1.5 font-bold transition-colors shadow-xs"
                title="Reset zoom to 100% and pan to center"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
                <span>Reset Default</span>
              </button>
            </div>
          </div>
        </div>

        {/* Modal Footer: Cancel & Apply */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-colors"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleApply}
            className="px-6 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg transition-transform active:scale-95"
          >
            <Check className="w-4 h-4" />
            <span>Apply Positioning</span>
          </button>
        </div>
      </div>
    </div>
  );
};
