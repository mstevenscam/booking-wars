/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Tabletop Plinth & Battlefield Arena
 *
 * Renders the physical tabletop sandstone chassis and dynamic dual-side combat bays.
 *
 * Visual Aesthetics:
 * - Sandstone slab chassis (#0f172a / #1e293b dark slate-granite tone)
 * - Warm brass trim inlay and dividing counter bar (#d97706 / #b45309)
 * - Independent player and opponent tactical bays (5 to 10 slots each)
 * - Recessed bay bevels with distinct empty vs occupied pedestal styling
 * - Smooth pointer hover and selection highlights
 */

import React, { useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { BattlefieldSlotView, AttachedEquipmentView } from '../../types';
import { TacticalBaySocket } from './TacticalBaySocket';

interface TabletopPlinthProps {
  playerCapacity: number;     // 5 to 10
  opponentCapacity: number;   // 5 to 10
  playerSlots?: ReadonlyArray<BattlefieldSlotView>;
  opponentSlots?: ReadonlyArray<BattlefieldSlotView>;
  activePlayerSide?: 'PLAYER' | 'OPPONENT';
  selectedSlot?: { side: 'PLAYER' | 'OPPONENT'; index: number } | null;
  legalTargetSlotIndices?: number[];
  legalOpponentTargetSlotIndices?: number[];
  dragHoveredSlotIndex?: number | null;
  animatingAttackerSlot?: number | null;
  impactedSlotKey?: string | null;
  damagePopups?: Array<{ targetKey: string; text: string; kind?: 'hp' | 'buf' | 'morale'; type?: string }>;
  animationSpeedMultiplier?: number;
  isInstantAnimation?: boolean;
  onSlotClick?: (side: 'PLAYER' | 'OPPONENT', slotIndex: number) => void;
  onInspectEquipment?: (item: AttachedEquipmentView) => void;
}

const SLOT_WIDTH = 1.5;
const SLOT_DEPTH = 2.1;
const SLOT_SPACING = 0.25;
const STRIDE = SLOT_WIDTH + SLOT_SPACING; // 1.75 units

export const TabletopPlinth: React.FC<TabletopPlinthProps> = React.memo(({
  playerCapacity = 5,
  opponentCapacity = 5,
  playerSlots = [],
  opponentSlots = [],
  activePlayerSide = 'PLAYER',
  selectedSlot,
  legalTargetSlotIndices = [],
  legalOpponentTargetSlotIndices = [],
  dragHoveredSlotIndex = null,
  animatingAttackerSlot = null,
  impactedSlotKey = null,
  damagePopups = [],
  animationSpeedMultiplier = 1,
  isInstantAnimation = false,
  onSlotClick,
  onInspectEquipment,
}) => {
  const maxCap = Math.max(playerCapacity, opponentCapacity);
  const totalArenaWidth = Math.max(10.5, maxCap * STRIDE + 1.5);
  // Gate 4B-1: arenaDepth calibrated to 7.0 for 75% vertical viewport occupancy
  const arenaDepth = 7.0;

  // Materials: Warm Walnut Chassis & Sandstone Tabletop Surface with Clamped Metalness (0.15-0.25)
  const materials = useMemo(() => ({
    chassis: new THREE.MeshStandardMaterial({
      color: '#352315',
      roughness: 0.78,
      metalness: 0.15,
    }),
    tabletopFelt: new THREE.MeshStandardMaterial({
      color: '#c2a678',
      roughness: 0.85,
      metalness: 0.08,
    }),
    brassTrim: new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.35,
      metalness: 0.25,
    }),
    brassDividingLine: new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.3,
      metalness: 0.25,
    }),
  }), []);

  // Dispose materials on unmount
  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [materials]);

  // Compute bay coordinates for a given side
  const computeBayCoords = (capacity: number, zCenter: number) => {
    return Array.from({ length: capacity }, (_, i) => {
      const x = (i - (capacity - 1) / 2) * STRIDE;
      return { index: i, x, z: zCenter };
    });
  };

  const opponentBays = useMemo(() => computeBayCoords(opponentCapacity, -1.70), [opponentCapacity]);
  const playerBays = useMemo(() => computeBayCoords(playerCapacity, 1.70), [playerCapacity]);

  return (
    <group position={[0, 0, 0]}>
      {/* 1. Base Sandstone Chassis Plinth */}
      <mesh position={[0, -0.4, 0]} receiveShadow castShadow material={materials.chassis}>
        <boxGeometry args={[totalArenaWidth + 1.0, 0.6, arenaDepth + 1.0]} />
      </mesh>

      {/* 2. Raised Tabletop Felt Surface */}
      <mesh position={[0, -0.05, 0]} receiveShadow material={materials.tabletopFelt}>
        <boxGeometry args={[totalArenaWidth, 0.1, arenaDepth]} />
      </mesh>

      {/* 3. Perimeter Brass Bevel Trim */}
      <group position={[0, 0.01, 0]}>
        {/* Top & Bottom edge trims */}
        <mesh position={[0, 0, arenaDepth / 2]} material={materials.brassTrim}>
          <boxGeometry args={[totalArenaWidth + 0.1, 0.05, 0.12]} />
        </mesh>
        <mesh position={[0, 0, -arenaDepth / 2]} material={materials.brassTrim}>
          <boxGeometry args={[totalArenaWidth + 0.1, 0.05, 0.12]} />
        </mesh>
        {/* Left & Right edge trims */}
        <mesh position={[-totalArenaWidth / 2, 0, 0]} material={materials.brassTrim}>
          <boxGeometry args={[0.12, 0.05, arenaDepth + 0.1]} />
        </mesh>
        <mesh position={[totalArenaWidth / 2, 0, 0]} material={materials.brassTrim}>
          <boxGeometry args={[0.12, 0.05, arenaDepth + 0.1]} />
        </mesh>
      </group>

      {/* 4. Center Counter Brass Division Bar */}
      <mesh position={[0, 0.02, 0]} receiveShadow material={materials.brassDividingLine}>
        <boxGeometry args={[totalArenaWidth - 0.2, 0.04, 0.08]} />
      </mesh>

      {/* 5. Opponent Combat Bays */}
      <group position={[0, 0, 0]}>
        {opponentBays.map(bay => {
          const slotKey = `opp-${bay.index}`;
          const isAttacking = activePlayerSide === 'OPPONENT' && animatingAttackerSlot === bay.index;
          const isImpacted = impactedSlotKey === slotKey;
          const popup = damagePopups.find(p => p.targetKey === slotKey);
          const rawDmgType = popup?.kind ?? popup?.type;
          const dmgType = rawDmgType === 'buf' || rawDmgType === 'morale' ? rawDmgType : 'hp';

          return (
            <TacticalBaySocket
              key={`opp-bay-${bay.index}`}
              side="OPPONENT"
              slotIndex={bay.index}
              slotData={opponentSlots[bay.index]}
              position={[bay.x, 0.02, bay.z]}
              isSelected={selectedSlot?.side === 'OPPONENT' && selectedSlot?.index === bay.index}
              isLegalTarget={legalOpponentTargetSlotIndices.includes(bay.index)}
              isAttacking={isAttacking}
              isImpacted={isImpacted}
              damageText={popup?.text ?? null}
              damageType={dmgType}
              animationSpeedMultiplier={animationSpeedMultiplier}
              isInstantAnimation={isInstantAnimation}
              onClick={() => onSlotClick?.('OPPONENT', bay.index)}
              onSelect={() => onSlotClick?.('OPPONENT', bay.index)}
              onInspectEquipment={onInspectEquipment}
            />
          );
        })}
      </group>

      {/* 6. Player Combat Bays */}
      <group position={[0, 0, 0]}>
        {playerBays.map(bay => {
          const slotKey = `player-${bay.index}`;
          const isAttacking = activePlayerSide === 'PLAYER' && animatingAttackerSlot === bay.index;
          const isImpacted = impactedSlotKey === slotKey;
          const popup = damagePopups.find(p => p.targetKey === slotKey);
          const rawDmgType = popup?.kind ?? popup?.type;
          const dmgType = rawDmgType === 'buf' || rawDmgType === 'morale' ? rawDmgType : 'hp';

          return (
            <TacticalBaySocket
              key={`player-bay-${bay.index}`}
              side="PLAYER"
              slotIndex={bay.index}
              slotData={playerSlots[bay.index]}
              position={[bay.x, 0.02, bay.z]}
              isSelected={selectedSlot?.side === 'PLAYER' && selectedSlot?.index === bay.index}
              isLegalTarget={legalTargetSlotIndices.includes(bay.index)}
              isHoveredDropTarget={dragHoveredSlotIndex === bay.index}
              isAttacking={isAttacking}
              isImpacted={isImpacted}
              damageText={popup?.text ?? null}
              damageType={dmgType}
              animationSpeedMultiplier={animationSpeedMultiplier}
              isInstantAnimation={isInstantAnimation}
              onClick={() => onSlotClick?.('PLAYER', bay.index)}
              onSelect={() => onSlotClick?.('PLAYER', bay.index)}
              onInspectEquipment={onInspectEquipment}
            />
          );
        })}
      </group>
    </group>
  );
});
