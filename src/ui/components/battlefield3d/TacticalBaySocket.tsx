/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * 3D Tactical Battlefield Bay Socket
 *
 * Renders an individual tactical combat bay on the sandstone plinth.
 * Empty bays appear as recessed brass trays; occupied bays mount the
 * dimensional MinionPedestal. Preserves engine slot indices and gaps.
 */

import React from 'react';
import * as THREE from 'three';
import { BattlefieldSlotView, AttachedEquipmentView } from '../../types';
import { MinionPedestal } from './MinionPedestal';

interface TacticalBaySocketProps {
  side: 'PLAYER' | 'OPPONENT';
  slotIndex: number;
  slotData?: BattlefieldSlotView | null;
  position: [number, number, number];
  isSelected?: boolean;
  isHovered?: boolean;
  isLegalTarget?: boolean;
  isHoveredDropTarget?: boolean;
  isAttacking?: boolean;
  isImpacted?: boolean;
  damageText?: string | null;
  damageType?: 'hp' | 'morale' | 'buf';
  animationSpeedMultiplier?: number;
  isInstantAnimation?: boolean;
  onClick?: () => void;
  onSelect?: () => void;
  onInspectEquipment?: (item: AttachedEquipmentView) => void;
}

// Static shared materials hoisted to module scope (matches MinionPedestal.tsx): one allocation for all bays.
const materials = {
  emptyTrayFloor: new THREE.MeshStandardMaterial({
    color: '#8c6d46',
    roughness: 0.8,
    metalness: 0.15,
  }),
  recessedBrassBezel: new THREE.MeshStandardMaterial({
    color: '#d97706',
    roughness: 0.4,
    metalness: 0.25,
  }),
  cornerBracket: new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    roughness: 0.35,
    metalness: 0.25,
  }),
  hoverHighlight: new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: new THREE.Color('#78350f'),
    emissiveIntensity: 0.5,
    roughness: 0.3,
    metalness: 0.2,
  }),
  legalTargetGlow: new THREE.MeshStandardMaterial({
    color: '#10b981',
    emissive: new THREE.Color('#059669'),
    emissiveIntensity: 0.8,
    roughness: 0.25,
    metalness: 0.15,
  }),
  hoverDropBeam: new THREE.MeshStandardMaterial({
    color: '#34d399',
    emissive: new THREE.Color('#10b981'),
    emissiveIntensity: 1.2,
    transparent: true,
    opacity: 0.45,
  }),
  enemyTargetGlow: new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: new THREE.Color('#b91c1c'),
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.15,
  }),
};

export const TacticalBaySocket: React.FC<TacticalBaySocketProps> = React.memo(({
  side,
  slotIndex,
  slotData,
  position,
  isSelected = false,
  isHovered = false,
  isLegalTarget = false,
  isHoveredDropTarget = false,
  isAttacking = false,
  isImpacted = false,
  damageText = null,
  damageType = 'hp',
  animationSpeedMultiplier = 1,
  isInstantAnimation = false,
  onClick,
  onSelect,
  onInspectEquipment,
}) => {
  const isOccupied = Boolean(slotData?.character);
  const character = slotData?.character ?? null;
  const handleSelect = onSelect ?? onClick;
  const isEnemyTargetHighlight = side === 'OPPONENT' && isLegalTarget && !isSelected;

  return (
    <group
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        handleSelect?.();
      }}
    >
      {/* 1. Base Recessed Brass Tray Cavity (Width 1.5, Depth 2.1) */}
      <mesh
        position={[0, -0.015, 0]}
        receiveShadow
        material={isHovered ? materials.hoverHighlight : materials.emptyTrayFloor}
        onClick={(e) => {
          e.stopPropagation();
          handleSelect?.();
        }}
      >
        <boxGeometry args={[1.48, 0.03, 2.08]} />
      </mesh>

      {/* 2. Recessed Brass Trim Edging */}
      <mesh
        position={[0, 0.005, 0]}
        material={
          isEnemyTargetHighlight
            ? materials.enemyTargetGlow
            : isLegalTarget
              ? materials.legalTargetGlow
              : materials.recessedBrassBezel
        }
        onClick={(e) => {
          e.stopPropagation();
          handleSelect?.();
        }}
      >
        {/* Subtle rim wire box around the bay perimeter */}
        <boxGeometry args={[1.52, 0.02, 2.12]} />
      </mesh>

      {/* 2b. Gate 4B-3: Targeting Ray / Beacon for Legal Target & Hover */}
      {isLegalTarget && (
        <group
          position={[0, 0.03, 0]}
          onClick={(e) => {
            e.stopPropagation();
            handleSelect?.();
          }}
        >
          {/* Pulsing targeting ring around bay */}
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.7, 0.88, 32]} />
            <meshBasicMaterial
              color={isEnemyTargetHighlight ? '#ef4444' : isHoveredDropTarget ? '#34d399' : '#10b981'}
              transparent
              opacity={isHoveredDropTarget ? 0.9 : 0.65}
            />
          </mesh>

          {/* Vertical beacon column on hovered drop target */}
          {isHoveredDropTarget && (
            <mesh position={[0, 0.9, 0]} material={materials.hoverDropBeam}>
              <cylinderGeometry args={[0.65, 0.75, 1.8, 24]} />
            </mesh>
          )}
        </group>
      )}

      {/* 3. Engraved Bay Number Indicator (When empty) */}
      {!isOccupied && (
        <group
          position={[0, 0.01, 0]}
          onClick={(e) => {
            e.stopPropagation();
            handleSelect?.();
          }}
        >
          {/* Subtle corner registration brackets */}
          <mesh position={[-0.68, 0, -0.98]} material={materials.cornerBracket}>
            <boxGeometry args={[0.08, 0.01, 0.08]} />
          </mesh>
          <mesh position={[0.68, 0, -0.98]} material={materials.cornerBracket}>
            <boxGeometry args={[0.08, 0.01, 0.08]} />
          </mesh>
          <mesh position={[-0.68, 0, 0.98]} material={materials.cornerBracket}>
            <boxGeometry args={[0.08, 0.01, 0.08]} />
          </mesh>
          <mesh position={[0.68, 0, 0.98]} material={materials.cornerBracket}>
            <boxGeometry args={[0.08, 0.01, 0.08]} />
          </mesh>
        </group>
      )}

      {/* 4. Occupied Minion Pedestal (Preserves gaps when slot is empty) */}
      {isOccupied && character && (
        <MinionPedestal
          card={character}
          isPlayer={side === 'PLAYER'}
          isSelected={isSelected}
          isHovered={isHovered}
          isAttacking={isAttacking}
          isImpacted={isImpacted}
          damageText={damageText}
          damageType={damageType}
          animationSpeedMultiplier={animationSpeedMultiplier}
          isInstantAnimation={isInstantAnimation}
          onClick={handleSelect}
          onInspectEquipment={onInspectEquipment}
        />
      )}
    </group>
  );
});
