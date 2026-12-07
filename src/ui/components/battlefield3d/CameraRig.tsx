/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * High-Angle 58° Camera Rig
 *
 * Controls the primary battlefield perspective camera:
 * - Locked 58° pitch angle: theta = arctan(12.0 / 7.5) = 57.99° ≈ 58°.
 * - Dynamic capacity scaling: adapts smoothly from 5 bays to 10 bays without clipping.
 * - Responsive aspect ratio compensation: k_aspect = max(1.0, 1.60 / A).
 * - Smooth framing lerp and look-at target at the tabletop counter center (0, 0, 0).
 */

import React, { useRef } from 'react';
import { useThree, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface CameraRigProps {
  maxCapacity?: number;      // 5 to 10 bays
  traumaIntensity?: number;  // 0 to 1 for impact trauma shake
  animationSpeedMultiplier?: number;
  isInstantAnimation?: boolean;
}

export function calculateCameraRigParameters(maxCapacity: number = 5, aspect: number = 1.777) {
  const kAspect = Math.max(1.0, 1.75 / Math.max(0.1, aspect));
  const clampedCap = Math.max(5, Math.min(10, maxCapacity));
  const kCap = 1.0 + (clampedCap - 5) * 0.11;
  const kTotal = kCap * kAspect;
  return {
    kTotal,
    cameraY: 7.5 * kTotal,
    cameraZ: 4.686 * kTotal,
    pitchAngleDeg: (Math.atan2(7.5, 4.686) * 180) / Math.PI,
  };
}

export const CameraRig: React.FC<CameraRigProps> = ({
  maxCapacity = 5,
  traumaIntensity = 0,
  animationSpeedMultiplier = 1,
  isInstantAnimation = false,
}) => {
  const { camera, size } = useThree();
  const lookAtTarget = useRef(new THREE.Vector3(0, 0, 0));
  // Gate 4B-1 target base position: (0, 7.5, 4.686) -> arctan(7.5 / 4.686) = 57.9946° ≈ 58°
  const currentPos = useRef(new THREE.Vector3(0, 7.5, 4.686));
  const initializedRef = useRef(false);

  useFrame((_, delta) => {
    // 1. Calculate aspect ratio compensation
    const aspect = size.width / Math.max(1, size.height);
    const kAspect = Math.max(1.0, 1.75 / aspect);

    // 2. Calculate capacity expansion compensation (5 to 10 bays)
    const clampedCap = Math.max(5, Math.min(10, maxCapacity));
    const kCap = 1.0 + (clampedCap - 5) * 0.11;

    // 3. Combined scaling factor preserving constant 58° pitch angle
    const kTotal = kCap * kAspect;

    // Base coordinates: y=7.5, z=4.686 -> arctan(7.5 / 4.686) = 57.9946° ≈ 58°
    const targetY = 7.5 * kTotal;
    const targetZ = 4.686 * kTotal;
    const targetX = 0;

    const dx = Math.abs(currentPos.current.x - targetX);
    const dy = Math.abs(currentPos.current.y - targetY);
    const dz = Math.abs(currentPos.current.z - targetZ);

    const activeTrauma = isInstantAnimation ? 0 : traumaIntensity;

    // Early return when converged and stationary with no trauma shake
    if (initializedRef.current && activeTrauma <= 0 && dx < 0.001 && dy < 0.001 && dz < 0.001) {
      return;
    }

    // Optional subtle trauma shake offset
    let shakeX = 0;
    let shakeY = 0;
    let shakeZ = 0;
    if (activeTrauma > 0) {
      const shakeMag = Math.pow(Math.min(1, activeTrauma), 2) * 0.25;
      shakeX = (Math.random() - 0.5) * shakeMag;
      shakeY = (Math.random() - 0.5) * shakeMag;
      shakeZ = (Math.random() - 0.5) * shakeMag;
    }

    // Smooth lerp toward ideal target framing (responsiveness factor scaled safely by animation speed)
    const speedFactor = Math.max(0.35, Math.min(2.5, animationSpeedMultiplier));
    const lerpSpeed = isInstantAnimation ? 1.0 : Math.min(1.0, delta * 6.0 * speedFactor);
    currentPos.current.x = THREE.MathUtils.lerp(currentPos.current.x, targetX + shakeX, lerpSpeed);
    currentPos.current.y = THREE.MathUtils.lerp(currentPos.current.y, targetY + shakeY, lerpSpeed);
    currentPos.current.z = THREE.MathUtils.lerp(currentPos.current.z, targetZ + shakeZ, lerpSpeed);

    camera.position.copy(currentPos.current);
    camera.lookAt(lookAtTarget.current);
    initializedRef.current = true;
  });

  return null;
};
