/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * 3D Themed Environment: Holiday Centre (CHRISTMAS_FANTASY)
 *
 * Implements the festive holiday booking centre:
 * - Lush pine garlands draped along background rafters.
 * - Multi-colored twinkling fairy lights (warm white, amber, berry red, forest green).
 * - Stone hearth fireplace with glowing orange embers and flickering firelight.
 * - Frosted timber-framed mullioned window pane with falling snow particles.
 * - Stacked holiday gift boxes wrapped in festive paper with ribbon bows.
 */

import React, { useMemo, useEffect } from 'react';
import * as THREE from 'three';

export const HolidayCentreEnvironment: React.FC = () => {
  const materials = useMemo(() => ({
    pineNeedles: new THREE.MeshStandardMaterial({
      color: '#14532d',
      roughness: 0.9,
    }),
    pinecone: new THREE.MeshStandardMaterial({
      color: '#451a03',
      roughness: 0.8,
    }),
    ribbonRed: new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.4,
      metalness: 0.2,
    }),
    ribbonGold: new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.35,
      metalness: 0.25,
    }),
    stoneHearth: new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.95,
      metalness: 0.05,
    }),
    emberGlow: new THREE.MeshStandardMaterial({
      color: '#ea580c',
      emissive: new THREE.Color('#ea580c'),
      emissiveIntensity: 1.8,
      roughness: 0.4,
    }),
    windowFrame: new THREE.MeshStandardMaterial({
      color: '#292524',
      roughness: 0.8,
    }),
    frostedGlass: new THREE.MeshStandardMaterial({
      color: '#93c5fd',
      roughness: 0.2,
      transparent: true,
      opacity: 0.55,
    }),
    giftRed: new THREE.MeshStandardMaterial({
      color: '#b91c1c',
      roughness: 0.5,
    }),
    giftGreen: new THREE.MeshStandardMaterial({
      color: '#15803d',
      roughness: 0.5,
    }),
    giftGold: new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.4,
      metalness: 0.25,
    }),
    fairyWhite: new THREE.MeshBasicMaterial({ color: '#fef08a' }),
    fairyRed: new THREE.MeshBasicMaterial({ color: '#f87171' }),
    fairyGreen: new THREE.MeshBasicMaterial({ color: '#4ade80' }),
    fairyBlue: new THREE.MeshBasicMaterial({ color: '#60a5fa' }),
    snowParticle: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  }), []);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [materials]);

  // Precomputed garland segment offsets
  const garlandNodes = [-8, -6, -4, -2, 0, 2, 4, 6, 8];

  return (
    <group name="holiday-centre-environment" position={[0, 0, 0]}>
      {/* 1. Festive Pine Needle Garland & Fairy Lights Rafter */}
      <group position={[0, 5.8, -5.5]}>
        {/* Overhead wood rafter beam */}
        <mesh material={materials.windowFrame}>
          <boxGeometry args={[20, 0.25, 0.25]} />
        </mesh>

        {/* Draped pine garland swags */}
        {garlandNodes.map((gx, idx) => {
          const sagY = -Math.sin(((idx / (garlandNodes.length - 1)) * Math.PI)) * 0.45;
          const fairyMat = idx % 4 === 0 
            ? materials.fairyWhite 
            : idx % 4 === 1 
              ? materials.fairyRed 
              : idx % 4 === 2 
                ? materials.fairyGreen 
                : materials.fairyBlue;

          return (
            <group key={`garland-${gx}`} position={[gx, sagY, 0.15]}>
              {/* Pine cluster */}
              <mesh material={materials.pineNeedles}>
                <sphereGeometry args={[0.32, 8, 8]} />
              </mesh>
              {/* Pinecone accent */}
              {idx % 2 === 0 && (
                <mesh position={[0, -0.25, 0]} material={materials.pinecone}>
                  <cylinderGeometry args={[0.04, 0.09, 0.22, 6]} />
                </mesh>
              )}
              {/* Twinkling fairy light bulb */}
              <mesh position={[0.12, 0.1, 0.15]} material={fairyMat}>
                <sphereGeometry args={[0.07, 8, 8]} />
              </mesh>
              {/* Red Ribbon Bow at every other node */}
              {idx % 3 === 0 && (
                <mesh position={[0, 0.2, 0.1]} material={materials.ribbonRed}>
                  <boxGeometry args={[0.22, 0.12, 0.06]} />
                </mesh>
              )}
            </group>
          );
        })}
      </group>

      {/* 2. Cozy Stone Hearth & Fireplace Embers (Right Flank) */}
      <group position={[8.4, 1.8, -1.8]} rotation={[0, -0.4, 0]}>
        {/* Fireplace stone mantle */}
        <mesh receiveShadow material={materials.stoneHearth}>
          <boxGeometry args={[2.4, 3.6, 1.2]} />
        </mesh>
        {/* Firebox cavity */}
        <mesh position={[0, -0.6, 0.3]} material={materials.windowFrame}>
          <boxGeometry args={[1.6, 1.6, 0.9]} />
        </mesh>
        {/* Glowing fire embers bed */}
        <group position={[0, -1.2, 0.45]}>
          <mesh material={materials.emberGlow}>
            <boxGeometry args={[1.3, 0.25, 0.5]} />
          </mesh>
        </group>
      </group>

      {/* 3. Frosted Mullioned Window Pane with Snow (Left Flank) */}
      <group position={[-8.4, 3.2, -2.0]} rotation={[0, 0.42, 0]}>
        {/* Window outer timber frame */}
        <mesh material={materials.windowFrame}>
          <boxGeometry args={[3.2, 4.4, 0.15]} />
        </mesh>
        {/* Frosted translucent glass pane */}
        <mesh position={[0, 0, 0.02]} material={materials.frostedGlass}>
          <planeGeometry args={[2.9, 4.1]} />
        </mesh>
        {/* Mullion muntin bars */}
        <mesh position={[0, 0, 0.05]} material={materials.windowFrame}>
          <boxGeometry args={[0.08, 4.1, 0.08]} />
        </mesh>
        <mesh position={[0, 0, 0.05]} material={materials.windowFrame}>
          <boxGeometry args={[2.9, 0.08, 0.08]} />
        </mesh>

        {/* Soft falling snow particles outside window */}
        {[
          [-0.8, 1.5, -0.2], [0.4, 1.2, -0.2], [-0.3, 0.7, -0.2],
          [0.9, 0.3, -0.2], [-0.9, -0.4, -0.2], [0.2, -0.8, -0.2],
          [-0.5, -1.3, -0.2], [0.7, -1.5, -0.2]
        ].map(([sx, sy, sz], idx) => (
          <mesh key={`snow-${idx}`} position={[sx, sy, sz]} material={materials.snowParticle}>
            <sphereGeometry args={[0.035, 6, 6]} />
          </mesh>
        ))}
      </group>

      {/* 4. Wrapped Holiday Gift Boxes (Beside Front Plinth) */}
      <group position={[-7.2, 0.4, 2.4]} rotation={[0, 0.25, 0]}>
        {/* Bottom Red Gift Box */}
        <mesh castShadow material={materials.giftRed}>
          <boxGeometry args={[1.0, 0.8, 0.9]} />
        </mesh>
        <mesh position={[0, 0, 0]} material={materials.ribbonGold}>
          <boxGeometry args={[1.02, 0.82, 0.18]} />
        </mesh>
        <mesh position={[0, 0, 0]} material={materials.ribbonGold}>
          <boxGeometry args={[0.18, 0.82, 0.92]} />
        </mesh>

        {/* Top Green Gift Box */}
        <group position={[0.1, 0.65, 0]} rotation={[0, -0.3, 0]}>
          <mesh castShadow material={materials.giftGreen}>
            <boxGeometry args={[0.7, 0.5, 0.7]} />
          </mesh>
          <mesh material={materials.ribbonRed}>
            <boxGeometry args={[0.72, 0.52, 0.14]} />
          </mesh>
        </group>
      </group>

      {/* Small Gold Gift on Right */}
      <group position={[7.3, 0.25, 2.6]} rotation={[0, -0.4, 0]}>
        <mesh castShadow material={materials.giftGold}>
          <boxGeometry args={[0.65, 0.5, 0.65]} />
        </mesh>
        <mesh material={materials.ribbonRed}>
          <boxGeometry args={[0.67, 0.52, 0.12]} />
        </mesh>
      </group>
    </group>
  );
};
