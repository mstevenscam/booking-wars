/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Holiday Centre Interactive Cosmetic Props (Easter Eggs)
 *
 * 1. Snowglobe: Click swirls miniature snow particles inside sphere.
 * 2. Fairy Lights Garland: Click triggers pulsating glow ripple.
 * 3. Nutcracker Soldier: Click chomps wooden jaw mechanism.
 * 4. Holiday Gift Box: Click triggers festive elastic squash & wobble.
 *
 * Guaranteed: Pure visual animation, zero audio, no state mutation.
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import * as THREE from 'three';

export const HolidayProps: React.FC = () => {
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const scheduleReset = (cb: () => void, ms: number) => {
    const id = setTimeout(() => {
      timersRef.current.delete(id);
      cb();
    }, ms);
    timersRef.current.add(id);
  };
  // Prop 1: Snowglobe swirl
  const [snowSwirl, setSnowSwirl] = useState(false);

  // Prop 2: Fairy Lights Pulse
  const [lightsPulsing, setLightsPulsing] = useState(false);

  // Prop 3: Nutcracker Jaw Chomp
  const [jawOpen, setJawOpen] = useState(false);

  // Prop 4: Gift Box Jiggle
  const [giftJiggle, setGiftJiggle] = useState(false);

  const materials = useMemo(() => ({
    woodBase: new THREE.MeshStandardMaterial({
      color: '#451a03',
      roughness: 0.7,
    }),
    glassSphere: new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      roughness: 0.1,
      transparent: true,
      opacity: 0.45,
    }),
    snowParticle: new THREE.MeshBasicMaterial({
      color: '#ffffff',
    }),
    soldierRed: new THREE.MeshStandardMaterial({
      color: '#b91c1c',
      roughness: 0.4,
    }),
    soldierBlue: new THREE.MeshStandardMaterial({
      color: '#1d4ed8',
      roughness: 0.4,
    }),
    soldierGold: new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.35,
      metalness: 0.25,
    }),
    giftGold: new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.4,
      metalness: 0.25,
    }),
    giftRibbon: new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.3,
    }),
    garlandPulseGlow: new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: 2.0,
      transparent: true,
      opacity: 0.7,
    }),
  }), []);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
      timersRef.current.forEach(clearTimeout);
      timersRef.current.clear();
    };
  }, [materials]);

  return (
    <group name="holiday-interactive-props">
      {/* Prop 1: Interactive Snowglobe (Left Desk Ledge) */}
      <group
        position={[-7.2, 0.28, 1.4]}
        onClick={(e) => {
          e.stopPropagation();
          setSnowSwirl(true);
          scheduleReset(() => setSnowSwirl(false), 800);
        }}
      >
        {/* Mahogany Base Pedestal */}
        <mesh material={materials.woodBase}>
          <cylinderGeometry args={[0.26, 0.3, 0.12, 16]} />
        </mesh>
        {/* Glass Dome */}
        <mesh position={[0, 0.25, 0]} material={materials.glassSphere}>
          <sphereGeometry args={[0.26, 16, 16]} />
        </mesh>
        {/* Tiny Cabin inside */}
        <mesh position={[0, 0.12, 0]} material={materials.woodBase}>
          <boxGeometry args={[0.12, 0.1, 0.12]} />
        </mesh>
        {/* Swirling Snow Particles */}
        {snowSwirl && (
          <group position={[0, 0.25, 0]}>
            {[
              [-0.08, 0.08, 0.05], [0.08, -0.05, -0.06],
              [0.05, 0.12, -0.04], [-0.06, -0.08, 0.08],
              [0.02, 0.14, 0.06], [-0.1, 0.02, -0.08],
            ].map(([sx, sy, sz], idx) => (
              <mesh key={`snow-dot-${idx}`} position={[sx, sy, sz]} material={materials.snowParticle}>
                <sphereGeometry args={[0.02, 6, 6]} />
              </mesh>
            ))}
          </group>
        )}
      </group>

      {/* Prop 2: Interactive Fairy Lights Garland (Overhead) */}
      <group
        position={[0, 5.8, -5.3]}
        onClick={(e) => {
          e.stopPropagation();
          setLightsPulsing(true);
          scheduleReset(() => setLightsPulsing(false), 1000);
        }}
      >
        <mesh visible={false}>
          {/* Invisible interactive click hitbox across the garland */}
          <boxGeometry args={[18, 1.0, 0.5]} />
        </mesh>
        {lightsPulsing && (
          <mesh material={materials.garlandPulseGlow}>
            <boxGeometry args={[16, 0.16, 0.16]} />
          </mesh>
        )}
      </group>

      {/* Prop 3: Interactive Nutcracker Soldier (Right Desk Ledge) */}
      <group
        position={[7.5, 0.42, 1.6]}
        rotation={[0, -0.5, 0]}
        onClick={(e) => {
          e.stopPropagation();
          setJawOpen(true);
          scheduleReset(() => setJawOpen(false), 240);
        }}
      >
        {/* Boots & Trousers */}
        <mesh position={[0, -0.15, 0]} material={materials.soldierBlue}>
          <cylinderGeometry args={[0.08, 0.09, 0.25, 12]} />
        </mesh>
        {/* Tunic Torso */}
        <mesh position={[0, 0.1, 0]} material={materials.soldierRed}>
          <cylinderGeometry args={[0.09, 0.09, 0.25, 12]} />
        </mesh>
        {/* Golden Epaulets */}
        <mesh position={[0, 0.22, 0]} material={materials.soldierGold}>
          <boxGeometry args={[0.24, 0.04, 0.08]} />
        </mesh>
        {/* Head */}
        <mesh position={[0, 0.32, 0]} material={materials.soldierGold}>
          <sphereGeometry args={[0.08, 12, 12]} />
        </mesh>
        {/* Chomp Jaw Lever */}
        <mesh position={[0, jawOpen ? 0.23 : 0.27, 0.07]} material={materials.soldierRed}>
          <boxGeometry args={[0.06, 0.04, 0.06]} />
        </mesh>
      </group>

      {/* Prop 4: Interactive Festive Gift Box (Front Right Floor) */}
      <group
        position={[6.5, 0.35, 2.8]}
        rotation={[0, -0.3, giftJiggle ? 0.08 : 0]}
        onClick={(e) => {
          e.stopPropagation();
          setGiftJiggle(true);
          scheduleReset(() => setGiftJiggle(false), 300);
        }}
      >
        <mesh material={materials.giftGold}>
          <boxGeometry args={[0.8, 0.6, 0.8]} />
        </mesh>
        {/* Ribbon Cross */}
        <mesh material={materials.giftRibbon}>
          <boxGeometry args={[0.82, 0.62, 0.16]} />
        </mesh>
        <mesh material={materials.giftRibbon}>
          <boxGeometry args={[0.16, 0.62, 0.82]} />
        </mesh>
        {/* Ribbon Bow on Top */}
        <mesh position={[0, 0.34, 0]} material={materials.giftRibbon}>
          <sphereGeometry args={[0.12, 8, 8]} />
        </mesh>
      </group>
    </group>
  );
};
