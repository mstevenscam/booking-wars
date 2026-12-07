/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * 3D Floating Combat Damage Badge
 *
 * Renders high-visibility floating 3D combat numbers above minion or hero:
 * - Red for Character Stamina/Health damage.
 * - Amber for Supervisor/Player Health damage.
 * - Sky blue for Ablative Buffer absorption.
 */

import React, { useMemo, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface DamageBadge3DProps {
  text: string;
  type?: 'hp' | 'morale' | 'buf';
  position?: [number, number, number];
  animationSpeedMultiplier?: number;
  isInstantAnimation?: boolean;
}

const damageBadgeTextureCache = new Map<string, THREE.CanvasTexture>();

export function disposeDamageBadgeTextures(): void {
  damageBadgeTextureCache.forEach((tex) => tex.dispose());
  damageBadgeTextureCache.clear();
}

function getDamageBadgeTexture(text: string, badgeColor: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') {
    return null;
  }

  const key = `${badgeColor}_${text}`;
  if (damageBadgeTextureCache.has(key)) {
    return damageBadgeTextureCache.get(key)!;
  }

  // Bound cache size to avoid unbounded growth
  if (damageBadgeTextureCache.size > 64) {
    const oldestKey = damageBadgeTextureCache.keys().next().value;
    if (oldestKey) {
      damageBadgeTextureCache.get(oldestKey)?.dispose();
      damageBadgeTextureCache.delete(oldestKey);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 256, 96);

  // High-contrast pill background
  ctx.fillStyle = badgeColor;
  ctx.beginPath();
  ctx.roundRect(6, 6, 244, 84, 24);
  ctx.fill();

  ctx.lineWidth = 6;
  ctx.strokeStyle = '#f8fafc';
  ctx.stroke();

  // Crisp readable damage text
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px monospace, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 50, 224);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  damageBadgeTextureCache.set(key, texture);
  return texture;
}

export const DamageBadge3D: React.FC<DamageBadge3DProps> = ({
  text,
  type = 'hp',
  position = [0, 1.2, 0],
  animationSpeedMultiplier = 1,
  isInstantAnimation = false,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const elapsedRef = useRef<number>(0);

  useEffect(() => {
    elapsedRef.current = 0;
  }, [text, position[0], position[1], position[2]]);

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;
    if (isInstantAnimation) {
      group.position.set(position[0], position[1] + 0.14, position[2]);
      group.scale.setScalar(1.0);
      return;
    }
    elapsedRef.current += delta * Math.max(0.2, animationSpeedMultiplier);
    const t = Math.min(1, elapsedRef.current / 0.85);
    const easeOut = 1 - Math.pow(1 - t, 3);
    const popScale = t < 0.25 ? 0.65 + (t / 0.25) * 0.45 : 1.1 - Math.min(1, (t - 0.25) / 0.75) * 0.1;
    group.position.set(position[0], position[1] + easeOut * 0.34, position[2]);
    group.scale.setScalar(popScale);
  });

  const badgeColor = type === 'buf' ? '#0284c7' : type === 'morale' ? '#d97706' : '#dc2626';
  const textTexture = useMemo(() => getDamageBadgeTexture(text, badgeColor), [text, badgeColor]);

  const materials = useMemo(() => {
    return {
      backing: new THREE.MeshStandardMaterial({
        color: badgeColor,
        emissive: new THREE.Color(badgeColor),
        emissiveIntensity: 0.65,
        roughness: 0.35,
        metalness: 0.15,
      }),
      rim: new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        roughness: 0.25,
        metalness: 0.15,
      }),
      labelFace: textTexture
        ? new THREE.MeshBasicMaterial({
            map: textTexture,
            transparent: true,
          })
        : null,
    };
  }, [badgeColor, textTexture]);

  // Dispose per-instance materials when replaced or on unmount (shared cached textures are NOT disposed here)
  useEffect(() => {
    return () => {
      materials.backing.dispose();
      materials.rim.dispose();
      materials.labelFace?.dispose();
    };
  }, [materials]);

  return (
    <group ref={groupRef} position={position} rotation={[-Math.PI / 3, 0, 0]}>
      {/* 1. Pill Backing Plaque */}
      <mesh material={materials.backing}>
        <boxGeometry args={[0.9, 0.32, 0.08]} />
      </mesh>
      {/* 2. Silver Rim */}
      <mesh material={materials.rim}>
        <boxGeometry args={[0.94, 0.36, 0.04]} />
      </mesh>
      {/* 3. Readable Damage Text Plane */}
      {materials.labelFace && (
        <mesh position={[0, 0, 0.045]} material={materials.labelFace}>
          <planeGeometry args={[0.88, 0.30]} />
        </mesh>
      )}
    </group>
  );
};
