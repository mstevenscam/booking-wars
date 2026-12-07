/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * 3D Equipment Attachment Badge
 *
 * Renders an attached equipment item on the lateral flank of its host character pedestal.
 * Never consumes an independent character bay.
 */

import React, { useMemo, useState, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { AttachedEquipmentView } from '../../types';
import { getEquipmentCanvasTexture } from './utils/cardTextureGenerator';
import { detectPrefersReducedMotion } from '../../animation/combatTiming';

interface EquipmentBadgeProps {
  item: AttachedEquipmentView;
  index: number;
  total: number;
  animationSpeedMultiplier?: number;
  isInstantAnimation?: boolean;
  onInspect?: (item: AttachedEquipmentView) => void;
}

export const EquipmentBadge: React.FC<EquipmentBadgeProps> = ({
  item,
  index,
  total,
  animationSpeedMultiplier = 1,
  isInstantAnimation = false,
  onInspect,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const groupRef = useRef<THREE.Group>(null);
  const initialReduced = useMemo(() => isInstantAnimation || detectPrefersReducedMotion(), [isInstantAnimation]);
  const mountProgressRef = useRef<number>(initialReduced ? 1 : 0);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    if (isInstantAnimation) {
      mountProgressRef.current = 1;
      groupRef.current.scale.setScalar(isHovered ? 1.15 : 1.0);
      return;
    }
    if (mountProgressRef.current < 1) {
      const rate = 3.8 * Math.max(0.2, animationSpeedMultiplier);
      mountProgressRef.current = Math.min(1, mountProgressRef.current + delta * rate);
    }
    const easeOut = 1 - Math.pow(1 - mountProgressRef.current, 3);
    const targetScale = (isHovered ? 1.15 : 1.0) * (0.25 + 0.75 * easeOut);
    groupRef.current.scale.setScalar(targetScale);
  });

  // Stagger attachments along right flank: index 0 at -0.35, index 1 at 0.15, index 2 at 0.65
  const offsetZ = useMemo(() => {
    if (total <= 1) return 0;
    return -0.4 + index * 0.45;
  }, [index, total]);

  const texture = useMemo(() => {
    return getEquipmentCanvasTexture(item);
  }, [item]);

  const materials = useMemo(() => {
    return {
      brassRim: new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        roughness: 0.35,
        metalness: 0.25,
      }),
      face: texture
        ? new THREE.MeshStandardMaterial({
            map: texture,
            roughness: 0.45,
            metalness: 0.0,
          })
        : new THREE.MeshStandardMaterial({
            color: '#b45309',
            roughness: 0.5,
            metalness: 0.2,
          }),
    };
  }, [texture]);

  useEffect(() => {
    return () => {
      materials.brassRim.dispose();
      materials.face.dispose();
    };
  }, [materials]);

  return (
    <group
      ref={groupRef}
      position={[0.88, isHovered ? 0.14 : 0.08, offsetZ]}
      scale={initialReduced ? 1.0 : 0.25}
      onPointerOver={(e) => {
        e.stopPropagation();
        setIsHovered(true);
      }}
      onPointerOut={() => setIsHovered(false)}
      onClick={(e) => {
        e.stopPropagation();
        onInspect?.(item);
      }}
    >
      {/* 1. Base Brass Socket Disc */}
      <mesh
        castShadow
        receiveShadow
        rotation={[0, 0, 0]}
        material={materials.brassRim}
      >
        <cylinderGeometry args={[0.22, 0.24, 0.06, 32]} />
      </mesh>

      {/* 2. Top Circular Face Displaying Equipment Art */}
      <mesh
        position={[0, 0.032, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={materials.face}
      >
        <circleGeometry args={[0.21, 32]} />
      </mesh>
    </group>
  );
};
