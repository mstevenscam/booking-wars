/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * 3D Minion Pedestal
 *
 * Renders a deployed character on the 3D battlefield as a dimensional,
 * sculpted illustrated card medallion with department framing, Attack/Health
 * medallions, status indicators, and attached equipment sockets.
 */

import React, { useMemo, useState, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GameViewCard, AttachedEquipmentView } from '../../types';
import { getMinionCanvasTexture, disposeMinionTexture } from './utils/cardTextureGenerator';
import { EquipmentBadge } from './EquipmentBadge';
import { DamageBadge3D } from './vfx/DamageBadge3D';

// Module-scope shared static materials to avoid per-render allocations and clamp metalness (0.15-0.25)
const SHARED_PLAYER_CHASSIS_MAT = new THREE.MeshStandardMaterial({
  color: '#352315',
  roughness: 0.75,
  metalness: 0.15,
});

const SHARED_OPPONENT_CHASSIS_MAT = new THREE.MeshStandardMaterial({
  color: '#2c1a1d',
  roughness: 0.75,
  metalness: 0.15,
});

const SHARED_ATTACK_CYLINDER_MAT = new THREE.MeshStandardMaterial({
  color: '#dc2626',
  roughness: 0.35,
  metalness: 0.2,
});

const SHARED_HEALTH_CYLINDER_MAT = new THREE.MeshStandardMaterial({
  color: '#16a34a',
  roughness: 0.35,
  metalness: 0.2,
});

const SHARED_BRASS_TRIM_MAT = new THREE.MeshStandardMaterial({
  color: '#f59e0b',
  roughness: 0.35,
  metalness: 0.25,
});

const SHARED_SELECTION_GLOW_MAT = new THREE.MeshStandardMaterial({
  color: '#fbbf24',
  emissive: new THREE.Color('#d97706'),
  emissiveIntensity: 0.75,
  roughness: 0.25,
  metalness: 0.15,
});

const SHARED_READY_GLOW_MAT = new THREE.MeshStandardMaterial({
  color: '#10b981',
  emissive: new THREE.Color('#059669'),
  emissiveIntensity: 0.65,
  roughness: 0.25,
  metalness: 0.15,
});

const SHARED_GUARD_BORDER_MAT = new THREE.MeshStandardMaterial({
  color: '#b45309',
  emissive: new THREE.Color('#78350f'),
  emissiveIntensity: 0.25,
  roughness: 0.5,
  metalness: 0.2,
});

const SHARED_DEPT_FRAME_MATS: Record<string, THREE.MeshStandardMaterial> = {
  '#06b6d4': new THREE.MeshStandardMaterial({ color: '#06b6d4', roughness: 0.4, metalness: 0.25 }),
  '#f59e0b': new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4, metalness: 0.25 }),
  '#e11d48': new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.4, metalness: 0.25 }),
  '#a855f7': new THREE.MeshStandardMaterial({ color: '#a855f7', roughness: 0.4, metalness: 0.25 }),
  '#94a3b8': new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.4, metalness: 0.25 }),
};

interface MinionPedestalProps {
  card: GameViewCard;
  isPlayer: boolean;
  isSelected?: boolean;
  isHovered?: boolean;
  isAttacking?: boolean;
  isImpacted?: boolean;
  damageText?: string | null;
  damageType?: 'hp' | 'morale' | 'buf';
  animationSpeedMultiplier?: number;
  isInstantAnimation?: boolean;
  onClick?: () => void;
  onInspectEquipment?: (item: AttachedEquipmentView) => void;
}

export const MinionPedestal: React.FC<MinionPedestalProps> = React.memo(({
  card,
  isPlayer,
  isSelected = false,
  isHovered = false,
  isAttacking = false,
  isImpacted = false,
  damageText = null,
  damageType = 'hp',
  animationSpeedMultiplier = 1,
  isInstantAnimation = false,
  onClick,
  onInspectEquipment,
}) => {
  const [internalHover, setInternalHover] = useState(false);
  const activeHover = isHovered || internalHover;
  const pedestalGroupRef = useRef<THREE.Group>(null);
  const shudderPhaseRef = useRef<number>(0);

  const texture = useMemo(() => {
    return getMinionCanvasTexture(card, isPlayer);
  }, [card, isPlayer]);

  // Department frame colors
  const deptColor = useMemo(() => {
    switch (card.department) {
      case 'TECH':
        return '#06b6d4'; // Cyan
      case 'ADMIN':
        return '#f59e0b'; // Amber
      case 'FACILITIES':
        return '#e11d48'; // Rose
      case 'BOOKING':
      case 'CHAOS':
        return '#a855f7'; // Purple
      default:
        return '#94a3b8'; // Slate
    }
  }, [card.department]);

  const cardFaceMaterial = useMemo(() => {
    return texture
      ? new THREE.MeshStandardMaterial({
          map: texture,
          roughness: 0.45,
          metalness: 0.0,
        })
      : new THREE.MeshStandardMaterial({
          color: '#1e293b',
          roughness: 0.5,
          metalness: 0.0,
        });
  }, [texture]);

  useEffect(() => {
    return () => {
      cardFaceMaterial.dispose();
    };
  }, [cardFaceMaterial]);

  useEffect(() => {
    return () => {
      disposeMinionTexture(card.id);
    };
  }, [card.id]);

  const chassisMaterial = isPlayer ? SHARED_PLAYER_CHASSIS_MAT : SHARED_OPPONENT_CHASSIS_MAT;
  const deptFrameMaterial = SHARED_DEPT_FRAME_MATS[deptColor] || SHARED_DEPT_FRAME_MATS['#94a3b8'];

  // Normalized equipment list from either rich equipmentItems or legacy attachments
  const equipmentList: AttachedEquipmentView[] = useMemo(() => {
    if (card.equipmentItems && card.equipmentItems.length > 0) {
      return card.equipmentItems;
    }
    if (card.attachments && card.attachments.length > 0) {
      return card.attachments.map((name, i) => ({
        id: `gear-${card.id}-${i}`,
        name,
        attackBonus: 0,
        healthBonus: 0,
      }));
    }
    return [];
  }, [card.equipmentItems, card.attachments, card.id]);

  // Strike lunge & impact shudder target coordinates driven cleanly by global combatSpeed
  const targetLungeZ = isAttacking ? (isPlayer ? -0.85 : 0.85) : 0;
  const targetLungeY = isAttacking ? 0.14 : (activeHover ? 0.08 : 0);
  const targetScale = activeHover ? 1.04 : 1.0;

  useEffect(() => {
    if (!isImpacted) {
      shudderPhaseRef.current = 0;
    }
  }, [isImpacted]);

  useFrame((_, delta) => {
    const group = pedestalGroupRef.current;
    if (!group) return;

    if (isInstantAnimation) {
      group.position.set(0, targetLungeY, targetLungeZ);
      group.scale.setScalar(targetScale);
      return;
    }

    const speedFactor = Math.max(0.18, animationSpeedMultiplier);
    const lerpAlpha = Math.min(1, delta * 14 * speedFactor);
    group.position.z = THREE.MathUtils.lerp(group.position.z, targetLungeZ, lerpAlpha);
    group.position.y = THREE.MathUtils.lerp(group.position.y, targetLungeY, lerpAlpha);

    if (isImpacted) {
      shudderPhaseRef.current += delta * 28 * Math.max(0.2, animationSpeedMultiplier);
      group.position.x = Math.sin(shudderPhaseRef.current) * 0.065;
    } else {
      group.position.x = THREE.MathUtils.lerp(group.position.x, 0, lerpAlpha);
    }

    const nextScale = THREE.MathUtils.lerp(group.scale.x, targetScale, Math.min(1, delta * 12));
    group.scale.setScalar(nextScale);
  });

  return (
    <group
      ref={pedestalGroupRef}
      position={[0, 0, 0]}
      scale={1.0}
      onPointerOver={(e) => {
        e.stopPropagation();
        setInternalHover(true);
      }}
      onPointerOut={() => setInternalHover(false)}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
    >
      {/* 1. Base Sculpted Octagonal Stone Chassis */}
      <mesh
        position={[0, 0.1, 0]}
        castShadow
        receiveShadow
        material={chassisMaterial}
      >
        <boxGeometry args={[1.36, 0.2, 1.94]} />
      </mesh>

      {/* 2. Raised Department Metallic Frame Rim */}
      <mesh
        position={[0, 0.21, 0]}
        castShadow
        material={deptFrameMaterial}
      >
        <boxGeometry args={[1.38, 0.04, 1.96]} />
      </mesh>

      {/* 3. Recessed Card Face Plane (Artwork & Card Graphics at y = 0.232) */}
      <mesh
        position={[0, 0.232, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={cardFaceMaterial}
      >
        <planeGeometry args={[1.3, 1.88]} />
      </mesh>

      {/* 4. Physical 3D Attack Medallion Rim (Flat on chassis surface) */}
      <group position={[-0.48, 0.18, 0.72]}>
        <mesh castShadow material={SHARED_ATTACK_CYLINDER_MAT}>
          <cylinderGeometry args={[0.22, 0.24, 0.06, 24]} />
        </mesh>
        <mesh position={[0, 0.031, 0]} rotation={[-Math.PI / 2, 0, 0]} material={SHARED_BRASS_TRIM_MAT}>
          <ringGeometry args={[0.20, 0.24, 24]} />
        </mesh>
      </group>

      {/* 5. Physical 3D Health Medallion Rim (Flat on chassis surface) */}
      <group position={[0.48, 0.18, 0.72]}>
        <mesh castShadow material={SHARED_HEALTH_CYLINDER_MAT}>
          <cylinderGeometry args={[0.22, 0.24, 0.06, 24]} />
        </mesh>
        <mesh position={[0, 0.031, 0]} rotation={[-Math.PI / 2, 0, 0]} material={SHARED_BRASS_TRIM_MAT}>
          <ringGeometry args={[0.20, 0.24, 24]} />
        </mesh>
      </group>

      {/* 6. Enlarged Guard Barricade Stone Edging (Front edge facing opponent) */}
      {card.isGuard && (
        <mesh position={[0, 0.24, isPlayer ? -0.98 : 0.98]} material={SHARED_GUARD_BORDER_MAT}>
          <boxGeometry args={[1.48, 0.14, 0.14]} />
        </mesh>
      )}

      {/* 7. Selection / Targeting Gold Halo (Raised to y = 0.22) */}
      {isSelected && (
        <mesh position={[0, 0.22, 0]} material={SHARED_SELECTION_GLOW_MAT}>
          <boxGeometry args={[1.48, 0.02, 2.06]} />
        </mesh>
      )}

      {/* 7b. Visible Ready-to-Attack Green Halo when friendly minion !isExhausted */}
      {isPlayer && !card.isExhausted && !isSelected && (
        <mesh position={[0, 0.218, 0]} material={SHARED_READY_GLOW_MAT}>
          <boxGeometry args={[1.46, 0.02, 2.04]} />
        </mesh>
      )}

      {/* 8. Lateral Equipment Attachment Sockets (Right Flank) */}
      {equipmentList.map((eq, idx) => (
        <EquipmentBadge
          key={eq.id || idx}
          item={eq}
          index={idx}
          total={equipmentList.length}
          animationSpeedMultiplier={animationSpeedMultiplier}
          isInstantAnimation={isInstantAnimation}
          onInspect={onInspectEquipment}
        />
      ))}

      {/* 9. Floating 3D Combat Damage Badge */}
      {damageText && (
        <DamageBadge3D
          text={damageText}
          type={damageType}
          position={[0, 0.85, 0]}
          animationSpeedMultiplier={animationSpeedMultiplier}
          isInstantAnimation={isInstantAnimation}
        />
      )}
    </group>
  );
});
