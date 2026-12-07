/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Battlefield 3D Canvas
 *
 * Primary Three.js / React Three Fiber rendering pipeline for the 3D battlefield.
 *
 * Core Guarantees:
 * - Engine authority: consumes immutable visual state from useBattlefield3DState.
 * - Hardware Resilience: intercepts webglcontextlost, prevents default crash, and notifies parent.
 * - Lighting & Shadows: warm 3-point studio lighting with soft contact shadows.
 * - Tabletop aesthetics: sandstone chassis, brass trims, procedural felt arena.
 * - Dynamic capacity: independently supports 5 to 10 slots per combatant.
 * - Performance telemetry: tracks microsecond rAF frame pacing intervals and exposes stats.
 */

import React, { useRef, useEffect, useState, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CameraRig } from './CameraRig';
import { TabletopPlinth } from './TabletopPlinth';
import { EnvironmentDiorama } from './environments/EnvironmentDiorama';
import { InteractivePropManager } from './props/InteractivePropManager';
import { useBattlefield3DState } from './adapters/useBattlefield3DState';
import { Battlefield3DActionBridge } from './adapters/actionBridge3D';
import { defaultQualityManager, QualityConfig, QualityTier } from './qualityManager';
import { disposeAllCardTextures } from './utils/cardTextureGenerator';
import { disposeDamageBadgeTextures } from './vfx/DamageBadge3D';
import { VisualGameState, GameViewCard, AttachedEquipmentView, BattlefieldTheme } from '../../types';
import type { CombatTimingProfile } from '../../animation/combatTiming';

export interface PerformancePacingTelemetry {
  totalFrames: number;
  durationMs: number;
  avgIntervalMs: number;
  avgFps: number;
  medianIntervalMs: number;
  p95IntervalMs: number;
  maxIntervalMs: number;
  slowFrames: number;
}

interface Battlefield3DCanvasProps {
  state: VisualGameState;
  actionBridge?: Battlefield3DActionBridge;
  theme?: BattlefieldTheme;
  combatTiming?: CombatTimingProfile;
  selectedHandCard?: GameViewCard | null;
  selectedAttackerSlot?: number | null;
  animatingAttackerSlot?: number | null;
  impactedSlotKey?: string | null;
  damagePopups?: Array<{ id?: string; targetKey: string; text: string; kind?: 'hp' | 'buf' | 'morale'; type?: string }>;
  onCardDrop?: (slotIndex: number, cardId: string) => void;
  onInspectEquipment?: (item: AttachedEquipmentView) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
  onFpsUpdate?: (fps: number, slowFrames: number) => void;
  className?: string;
}

// Global hook for browser test telemetry and failure injection
declare global {
  interface Window {
    __BW_3D_PERF__?: () => PerformancePacingTelemetry;
    __BW_SIMULATE_CONTEXT_LOSS__?: () => boolean;
    __BW_RESTORE_CONTEXT__?: () => boolean;
  }
}

let lastReportedTelemetry: PerformancePacingTelemetry = {
  totalFrames: 0,
  durationMs: 0,
  avgIntervalMs: 16.66,
  avgFps: 60,
  medianIntervalMs: 16.66,
  p95IntervalMs: 16.66,
  maxIntervalMs: 16.66,
  slowFrames: 0,
};

// Inner scene telemetry monitor running inside R3F frame loop
const MAX_TELEMETRY_INTERVALS = 1000;

const SceneTelemetry: React.FC<{
  onFpsUpdate?: (fps: number, slowFrames: number) => void;
}> = ({ onFpsUpdate }) => {
  const lastTimeRef = useRef(performance.now());
  const startTimeRef = useRef(performance.now());
  const intervalsRef = useRef<number[]>([]);
  const writeIndexRef = useRef(0);
  const frameCountRef = useRef(0);
  const slowFramesRef = useRef(0);

  useFrame(() => {
    const now = performance.now();
    const rawDelta = now - lastTimeRef.current;
    lastTimeRef.current = now;
    // Clamp tab-switch / background resume spikes so quality tier doesn't permanently degrade
    if (rawDelta > 250) {
      return;
    }
    const delta = rawDelta;
    frameCountRef.current++;

    // Fixed-size circular buffer to eliminate O(N) array shift() on every frame
    if (intervalsRef.current.length < MAX_TELEMETRY_INTERVALS) {
      intervalsRef.current.push(delta);
    } else {
      intervalsRef.current[writeIndexRef.current] = delta;
      writeIndexRef.current = (writeIndexRef.current + 1) % MAX_TELEMETRY_INTERVALS;
    }

    if (delta > 18.18) {
      slowFramesRef.current++;
    }

    // Dynamic quality governor
    defaultQualityManager.reportFrameDelta(delta);

    // Report every 60 frames (~1 second)
    if (frameCountRef.current % 60 === 0 && onFpsUpdate) {
      const instantFps = delta > 0 ? Math.round(1000 / delta) : 60;
      onFpsUpdate(instantFps, slowFramesRef.current);
    }
  });

  useEffect(() => {
    // Expose exact statistical frame pacing telemetry to window for tests
    window.__BW_3D_PERF__ = (): PerformancePacingTelemetry => {
      const intervals = [...intervalsRef.current].sort((a, b) => a - b);
      const count = intervals.length;
      const totalDuration = performance.now() - startTimeRef.current;
      const sum = intervals.reduce((acc, val) => acc + val, 0);
      const avgInterval = count > 0 ? sum / count : 16.66;
      const median = count > 0 ? intervals[Math.floor(count * 0.5)] : 16.66;
      const p95 = count > 0 ? intervals[Math.floor(count * 0.95)] : 16.66;
      const max = count > 0 ? intervals[count - 1] : 16.66;
      const avgFps = avgInterval > 0 ? Math.round(1000 / avgInterval) : 60;

      const record: PerformancePacingTelemetry = {
        totalFrames: frameCountRef.current,
        durationMs: Math.round(totalDuration),
        avgIntervalMs: Number(avgInterval.toFixed(2)),
        avgFps,
        medianIntervalMs: Number(median.toFixed(2)),
        p95IntervalMs: Number(p95.toFixed(2)),
        maxIntervalMs: Number(max.toFixed(2)),
        slowFrames: slowFramesRef.current,
      };
      lastReportedTelemetry = record;
      return record;
    };

    return () => {
      // Keep fallback reader to last recorded telemetry
      window.__BW_3D_PERF__ = () => lastReportedTelemetry;
    };
  }, []);

  return null;
};

export const Battlefield3DCanvas: React.FC<Battlefield3DCanvasProps> = React.memo(({
  state,
  actionBridge,
  theme,
  combatTiming,
  selectedHandCard,
  selectedAttackerSlot = null,
  animatingAttackerSlot,
  impactedSlotKey,
  damagePopups = [],
  onCardDrop,
  onInspectEquipment,
  onContextLost,
  onContextRestored,
  onFpsUpdate,
  className = 'w-full h-full min-h-0 relative',
}) => {
  const derived = useBattlefield3DState(state);
  const activeTheme = theme ?? derived.theme;
  const animationSpeedMultiplier = combatTiming?.speedMultiplier ?? 1;
  const isInstantAnimation = Boolean(combatTiming?.isInstant || combatTiming?.reducedMotion);
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const glContextRef = useRef<WebGLRenderingContext | WebGL2RenderingContext | null>(null);
  const webglListenersCleanupRef = useRef<(() => void) | null>(null);
  const onContextLostRef = useRef(onContextLost);
  const onContextRestoredRef = useRef(onContextRestored);
  onContextLostRef.current = onContextLost;
  onContextRestoredRef.current = onContextRestored;
  const isUnmountingRef = useRef<boolean>(false);
  const lastSlotClickRef = useRef<number>(0);
  const [dragHoveredSlotIndex, setDragHoveredSlotIndex] = useState<number | null>(null);

  useEffect(() => {
    isUnmountingRef.current = false;
    return () => {
      isUnmountingRef.current = true;
      webglListenersCleanupRef.current?.();
      webglListenersCleanupRef.current = null;
      disposeAllCardTextures();
      disposeDamageBadgeTextures();
      defaultQualityManager.reset();
    };
  }, []);

  // Performance Quality Tier State & Subscription
  const [qualityConfig, setQualityConfig] = useState<QualityConfig>(() => defaultQualityManager.getConfig());

  useEffect(() => {
    (window as any).__BW_SET_QUALITY_TIER__ = (tier: QualityTier) => {
      defaultQualityManager.setTier(tier);
    };
    const unsubscribe = defaultQualityManager.subscribe(setQualityConfig);
    return () => {
      unsubscribe();
      delete (window as any).__BW_SET_QUALITY_TIER__;
    };
  }, []);

  // Compute legal drop/decision targets on player side
  const legalTargetSlotIndices = useMemo(() => {
    if (state.pendingDecision) {
      return (state.pendingDecision.eligibleSlots ?? [])
        .filter((s) => s.side === 'PLAYER')
        .map((s) => s.slotIndex);
    }
    if (!selectedHandCard) return [];
    const canAfford = state.player.shiftAvailable >= selectedHandCard.shiftCost;
    if (!canAfford) return [];

    if (selectedHandCard.cardType === 'CHARACTER') {
      // Empty friendly bays are legal
      return state.player.battlefield
        .filter((slot) => !slot.character)
        .map((slot) => slot.slotIndex);
    }
    if (selectedHandCard.cardType === 'EQUIPMENT') {
      // E-11: Only occupied friendly bays with < 2 attached equipment are legal targets
      return state.player.battlefield
        .filter((slot) => Boolean(slot.character) && (slot.character!.attachments?.length || 0) < 2)
        .map((slot) => slot.slotIndex);
    }
    if (selectedHandCard.cardType === 'INCIDENT' || selectedHandCard.cardType === 'POLICY') {
      // Any bay or battlefield area can authorize an Incident or Policy
      return state.player.battlefield.map((slot) => slot.slotIndex);
    }
    return [];
  }, [state.pendingDecision, selectedHandCard, state.player.shiftAvailable, state.player.battlefield]);

  // Compute legal decision/attack targets on opponent side
  const legalOpponentTargetSlotIndices = useMemo(() => {
    if (state.pendingDecision) {
      return (state.pendingDecision.eligibleSlots ?? [])
        .filter((s) => s.side === 'OPPONENT')
        .map((s) => s.slotIndex);
    }
    if (selectedAttackerSlot !== null && state.activePhase === 'OPERATIONAL_ACTION') {
      const attackerSlotView = state.player.battlefield.find(
        (s) => s.slotIndex === selectedAttackerSlot
      );
      const attackerHasInfiltration = Boolean(
        attackerSlotView?.character?.keywords?.some((k) =>
          k.toLowerCase().includes('infiltration')
        )
      );
      const hasGuards = state.opponent.battlefield.some(
        (s) => s.character && s.character.isGuard && s.character.stamina > 0
      );
      return state.opponent.battlefield
        .filter((s) => s.character && (!hasGuards || attackerHasInfiltration || s.character.isGuard))
        .map((s) => s.slotIndex);
    }
    return [];
  }, [state.pendingDecision, selectedAttackerSlot, state.activePhase, state.player.battlefield, state.opponent.battlefield]);

  // Player & Opponent bay horizontal positions for raycasting fallback
  const playerBays = useMemo(() => {
    const bays: Array<{ index: number; x: number }> = [];
    const startX = -((derived.playerCapacity - 1) * 1.75) / 2;
    for (let i = 0; i < derived.playerCapacity; i++) {
      bays.push({
        index: i,
        x: startX + i * 1.75,
      });
    }
    return bays;
  }, [derived.playerCapacity]);

  const opponentBays = useMemo(() => {
    const bays: Array<{ index: number; x: number }> = [];
    const startX = -((derived.opponentCapacity - 1) * 1.75) / 2;
    for (let i = 0; i < derived.opponentCapacity; i++) {
      bays.push({
        index: i,
        x: startX + i * 1.75,
      });
    }
    return bays;
  }, [derived.opponentCapacity]);

  // Raycasting helper from mouse event to nearest player slot
  const resolveBayFromClientCoords = (clientX: number, clientY: number): number | null => {
    const rect = canvasContainerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);

    // Check if pointer is vertically within the player front counter area
    if (ndcY > 0.3 || ndcY < -0.95) return null;

    // Approximate world X based on camera rig FOV and dynamic aspect ratio at plinth depth
    const aspect = rect.width / Math.max(1, rect.height);
    const kAspect = Math.max(1.0, 1.75 / aspect);
    const arenaHalfWidth = Math.max(5.5, derived.playerCapacity * 1.75 * 0.65) * kAspect * (aspect / (16 / 9));
    const xWorld = ndcX * arenaHalfWidth;

    let closestSlot: number | null = null;
    let minDistance = 1.45; // Capture radius around slot

    for (const bay of playerBays) {
      const dist = Math.abs(bay.x - xWorld);
      if (dist < minDistance) {
        minDistance = dist;
        closestSlot = bay.index;
      }
    }
    return closestSlot;
  };

  // Fallback resolver for both player and opponent bays on click
  const resolveSlotClickFromClientCoords = (
    clientX: number,
    clientY: number
  ): { side: 'PLAYER' | 'OPPONENT'; slotIndex: number } | null => {
    const rect = canvasContainerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);
    const aspect = rect.width / Math.max(1, rect.height);
    const kAspect = Math.max(1.0, 1.75 / aspect);
    const aspectScale = kAspect * (aspect / (16 / 9));

    if (ndcY <= 0.02 && ndcY >= -0.92) {
      const arenaHalfWidth = Math.max(5.5, derived.playerCapacity * 1.75 * 0.65) * aspectScale;
      const xWorld = ndcX * arenaHalfWidth;
      let closestSlot: number | null = null;
      let minDistance = 1.45;
      for (const bay of playerBays) {
        const dist = Math.abs(bay.x - xWorld);
        if (dist < minDistance) {
          minDistance = dist;
          closestSlot = bay.index;
        }
      }
      if (closestSlot !== null) return { side: 'PLAYER', slotIndex: closestSlot };
    } else if (ndcY > 0.02 && ndcY <= 0.88) {
      const arenaHalfWidth = Math.max(5.5, derived.opponentCapacity * 1.75 * 0.62) * aspectScale;
      const xWorld = ndcX * arenaHalfWidth;
      let closestSlot: number | null = null;
      let minDistance = 1.45;
      for (const bay of opponentBays) {
        const dist = Math.abs(bay.x - xWorld);
        if (dist < minDistance) {
          minDistance = dist;
          closestSlot = bay.index;
        }
      }
      if (closestSlot !== null) return { side: 'OPPONENT', slotIndex: closestSlot };
    }
    return null;
  };

  const dispatchSlotClick = (side: 'PLAYER' | 'OPPONENT', slotIndex: number) => {
    lastSlotClickRef.current = Date.now();
    if (!state.pendingDecision && selectedHandCard) {
      if (side === 'PLAYER') {
        onCardDrop?.(slotIndex, selectedHandCard.id);
        return;
      }
      if (selectedHandCard.cardType === 'INCIDENT' || selectedHandCard.cardType === 'POLICY') {
        // E-8: Clicking an opponent minion with an Incident/Policy selected delegates to actionBridge so it casts & targets cleanly
        actionBridge?.onSelectSlot?.(side, slotIndex);
        return;
      }
    }
    actionBridge?.onSelectSlot?.(side, slotIndex);
  };

  useEffect(() => {
    // Expose context loss simulation extension for authentic failure injection
    window.__BW_SIMULATE_CONTEXT_LOSS__ = (): boolean => {
      const gl = glContextRef.current;
      if (!gl) {
        console.warn('[Battlefield3DCanvas] No active WebGL context to lose.');
        return false;
      }
      const ext = gl.getExtension('WEBGL_lose_context');
      if (ext) {
        console.warn('[Battlefield3DCanvas] Invoking WEBGL_lose_context.loseContext()');
        ext.loseContext();
        return true;
      }
      console.warn('[Battlefield3DCanvas] WEBGL_lose_context extension not available.');
      return false;
    };

    window.__BW_RESTORE_CONTEXT__ = (): boolean => {
      const gl = glContextRef.current;
      if (!gl) return false;
      const ext = gl.getExtension('WEBGL_lose_context');
      if (ext) {
        console.info('[Battlefield3DCanvas] Invoking WEBGL_lose_context.restoreContext()');
        ext.restoreContext();
        return true;
      }
      return false;
    };

    return () => {
      delete window.__BW_SIMULATE_CONTEXT_LOSS__;
      delete window.__BW_RESTORE_CONTEXT__;
    };
  }, []);

  return (
    <div
      ref={canvasContainerRef}
      className={className}
      style={{ background: '#070b14' }}
      data-testid="battlefield-3d-canvas"
      onClick={(e) => {
        if (Date.now() - lastSlotClickRef.current < 160) return;
        const resolved = resolveSlotClickFromClientCoords(e.clientX, e.clientY);
        if (resolved) {
          dispatchSlotClick(resolved.side, resolved.slotIndex);
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        const bayIndex = resolveBayFromClientCoords(e.clientX, e.clientY);
        if (bayIndex !== dragHoveredSlotIndex) {
          setDragHoveredSlotIndex(bayIndex);
        }
      }}
      onDragLeave={() => {
        setDragHoveredSlotIndex(null);
      }}
      onDrop={(e) => {
        e.preventDefault();
        const cardId = e.dataTransfer.getData('text/plain') || selectedHandCard?.id;
        const bayIndex = resolveBayFromClientCoords(e.clientX, e.clientY);
        if (bayIndex !== null) {
          if (state.pendingDecision) {
            actionBridge?.onSelectSlot?.('PLAYER', bayIndex);
          } else if (cardId) {
            onCardDrop?.(bayIndex, cardId);
          }
        } else {
          // E-8: Support dropping offensive Incidents onto opponent side of the 3D arena
          const resolvedAny = resolveSlotClickFromClientCoords(e.clientX, e.clientY);
          if (resolvedAny) {
            if (state.pendingDecision) {
              actionBridge?.onSelectSlot?.(resolvedAny.side, resolvedAny.slotIndex);
            } else if (resolvedAny.side === 'OPPONENT') {
              actionBridge?.onSelectSlot?.('OPPONENT', resolvedAny.slotIndex);
            } else if (cardId) {
              onCardDrop?.(resolvedAny.slotIndex, cardId);
            }
          }
        }
        setDragHoveredSlotIndex(null);
      }}
    >
      <Canvas
        shadows={qualityConfig.shadows ? 'soft' : false}
        dpr={qualityConfig.dpr}
        gl={{
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
          stencil: false,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.35,
        }}
        camera={{
          fov: 50,
          near: 0.1,
          far: 100,
          position: [0, 7.5, 4.686],
        }}
        onCreated={({ gl }) => {
          const dom = gl.domElement;
          glContextRef.current = gl.getContext();
          webglListenersCleanupRef.current?.();

          const handleLost = (event: Event) => {
            event.preventDefault(); // Spec requirement: tells browser JS will handle recovery
            if (isUnmountingRef.current) {
              return;
            }
            console.warn('[Battlefield3DCanvas] webglcontextlost event received on canvas.');
            onContextLostRef.current?.();
          };

          const handleRestored = () => {
            if (isUnmountingRef.current) {
              return;
            }
            console.info('[Battlefield3DCanvas] webglcontextrestored event received on canvas.');
            onContextRestoredRef.current?.();
          };

          dom.addEventListener('webglcontextlost', handleLost);
          dom.addEventListener('webglcontextrestored', handleRestored);
          webglListenersCleanupRef.current = () => {
            dom.removeEventListener('webglcontextlost', handleLost);
            dom.removeEventListener('webglcontextrestored', handleRestored);
          };
        }}
      >
        {/* Background Color & Depth Fog */}
        <color attach="background" args={['#060a12']} />
        <fog attach="fog" args={['#060a12', 18, 55]} />

        {/* Studio Lighting Rig — Bright, Crisp 3D Object Illumination Across All 3 Themes */}
        {/* 0. Warm Sky / Slate Ground Hemisphere Fill (illuminates sides & undersides of props/pedestals) */}
        <hemisphereLight args={['#fffbeb', '#64748b', 1.25]} />

        {/* 1. Bright Neutral Ambient Fill */}
        <ambientLight intensity={1.05} color="#f1f5f9" />

        {/* 2. Key Warm Directional Sunlight */}
        <directionalLight
          position={[6, 14, 8]}
          intensity={1.95}
          color="#fffbeb"
          castShadow={qualityConfig.shadows}
          shadow-mapSize-width={qualityConfig.shadowMapSize}
          shadow-mapSize-height={qualityConfig.shadowMapSize}
          shadow-camera-near={0.5}
          shadow-camera-far={35}
          shadow-camera-left={-12}
          shadow-camera-right={12}
          shadow-camera-top={8}
          shadow-camera-bottom={-8}
          shadow-bias={-0.0001}
        />

        {/* 3. Cool Rim/Fill Light (simplified out on LOW quality tier) */}
        {qualityConfig.tier !== 'LOW' && (
          <directionalLight
            position={[-8, 10, -6]}
            intensity={0.95}
            color="#93c5fd"
          />
        )}

        {/* 4. Camera-Side Front Fill Light (crisp illumination on card faces, pedestals & front props) */}
        <directionalLight
          position={[0, 10, 9]}
          intensity={qualityConfig.tier === 'LOW' ? 0.95 : 0.65}
          color="#fef3c7"
        />

        {/* 5. Warm Overhead Center Tabletop Accent (simplified out on LOW quality tier) */}
        {qualityConfig.tier !== 'LOW' && (
          <pointLight
            position={[0, 7, 0]}
            intensity={0.75}
            color="#fde68a"
            distance={22}
          />
        )}

        {/* Dynamic High-Angle Camera Controller */}
        <CameraRig
          maxCapacity={derived.maxCapacity}
          animationSpeedMultiplier={animationSpeedMultiplier}
          isInstantAnimation={isInstantAnimation}
        />

        {/* 3D Themed Environment Diorama (Soundstage, Rental Centre, Holiday Centre) */}
        <EnvironmentDiorama theme={activeTheme} />

        {/* 12 Interactive Cosmetic Props (Easter Eggs) */}
        {qualityConfig.propsEnabled && (
          <InteractivePropManager theme={activeTheme} />
        )}

        {/* Procedural Sandstone Tabletop Battlefield Plinth */}
        <TabletopPlinth
          playerCapacity={derived.playerCapacity}
          opponentCapacity={derived.opponentCapacity}
          playerSlots={derived.playerSlots}
          opponentSlots={derived.opponentSlots}
          activePlayerSide={state.activePlayerSide}
          selectedSlot={
            selectedAttackerSlot !== null && selectedAttackerSlot !== undefined
              ? { side: 'PLAYER', index: selectedAttackerSlot }
              : null
          }
          legalTargetSlotIndices={legalTargetSlotIndices}
          legalOpponentTargetSlotIndices={legalOpponentTargetSlotIndices}
          dragHoveredSlotIndex={dragHoveredSlotIndex}
          animatingAttackerSlot={animatingAttackerSlot}
          impactedSlotKey={impactedSlotKey}
          damagePopups={damagePopups}
          animationSpeedMultiplier={animationSpeedMultiplier}
          isInstantAnimation={isInstantAnimation}
          onSlotClick={(side, slotIndex) => {
            dispatchSlotClick(side, slotIndex);
          }}
          onInspectEquipment={onInspectEquipment}
        />

        {/* Frame Loop Telemetry */}
        <SceneTelemetry onFpsUpdate={onFpsUpdate} />
      </Canvas>
    </div>
  );
});
