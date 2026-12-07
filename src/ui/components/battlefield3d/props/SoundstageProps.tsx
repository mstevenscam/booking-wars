/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Soundstage Interactive Cosmetic Props (Easter Eggs)
 *
 * 1. Studio Spotlight: Click pivots beam and toggles high/low key beam.
 * 2. On-Air Sign: Click toggles glowing red neon illumination.
 * 3. Clapperboard: Click opens and snaps the clapper arm shut.
 * 4. Camera Dolly Rig: Click glides the dolly along floor tracks.
 *
 * Guaranteed: Pure visual animation, zero audio, no state mutation.
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import * as THREE from 'three';

export const SoundstageProps: React.FC = () => {
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const scheduleReset = (cb: () => void, ms: number) => {
    const id = setTimeout(() => {
      timersRef.current.delete(id);
      cb();
    }, ms);
    timersRef.current.add(id);
  };
  // Prop 1: Spotlight Toggle & Pivot
  const [spotlightActive, setSpotlightActive] = useState(true);

  // Prop 2: On-Air Sign Toggle
  const [onAirActive, setOnAirActive] = useState(true);

  // Prop 3: Clapperboard Snap Animation
  const [clapperOpen, setClapperOpen] = useState(false);

  // Prop 4: Camera Dolly Glide
  const [dollyForward, setDollyForward] = useState(false);

  const materials = useMemo(() => ({
    metalBlack: new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.6,
      metalness: 0.25,
    }),
    steelChrome: new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.3,
      metalness: 0.25,
    }),
    signHousing: new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.7,
      metalness: 0.2,
    }),
    neonRedOn: new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: new THREE.Color('#dc2626'),
      emissiveIntensity: 2.0,
      roughness: 0.2,
    }),
    neonRedOff: new THREE.MeshStandardMaterial({
      color: '#450a0a',
      roughness: 0.8,
    }),
    clapperSlate: new THREE.MeshStandardMaterial({
      color: '#020617',
      roughness: 0.85,
    }),
    clapperWhiteStripe: new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.5,
    }),
    trackSteel: new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.35,
      metalness: 0.25,
    }),
    spotlightLensOn: new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: new THREE.Color('#fef08a'),
      emissiveIntensity: 1.6,
      roughness: 0.2,
    }),
    spotlightLensOff: new THREE.MeshStandardMaterial({
      color: '#713f12',
      emissive: new THREE.Color('#713f12'),
      emissiveIntensity: 0.25,
      roughness: 0.6,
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
    <group name="soundstage-interactive-props">
      {/* Prop 1: Interactive Key Spotlight (Truss Mount) */}
      <group
        position={[4.8, 6.8, -1]}
        rotation={[spotlightActive ? 0.35 : 0.15, -0.4, 0]}
        onClick={(e) => {
          e.stopPropagation();
          setSpotlightActive((prev) => !prev);
        }}
      >
        <mesh material={materials.metalBlack} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.32, 0.48, 0.9, 16]} />
        </mesh>
        <mesh position={[0, 0, 0.46]} material={spotlightActive ? materials.spotlightLensOn : materials.spotlightLensOff}>
          <circleGeometry args={[0.3, 16]} />
        </mesh>
      </group>

      {/* Prop 2: Interactive ON-AIR Neon Sign (Back Wall Mount) */}
      <group
        position={[0, 5.8, -6.2]}
        onClick={(e) => {
          e.stopPropagation();
          setOnAirActive((prev) => !prev);
        }}
      >
        {/* Sign Frame */}
        <mesh material={materials.signHousing}>
          <boxGeometry args={[2.4, 0.8, 0.2]} />
        </mesh>
        {/* Red Neon Faceplate */}
        <mesh position={[0, 0, 0.11]} material={onAirActive ? materials.neonRedOn : materials.neonRedOff}>
          <boxGeometry args={[2.2, 0.6, 0.05]} />
        </mesh>
      </group>

      {/* Prop 3: Interactive Clapperboard (Resting on Left Flight Case) */}
      <group
        position={[-8.4, 1.15, 1.2]}
        rotation={[-0.2, 0.3, 0]}
        onClick={(e) => {
          e.stopPropagation();
          setClapperOpen(true);
          scheduleReset(() => setClapperOpen(false), 240);
        }}
      >
        {/* Bottom Slate */}
        <mesh material={materials.clapperSlate}>
          <boxGeometry args={[0.8, 0.6, 0.04]} />
        </mesh>
        {/* Top Striped Clapper Arm */}
        <group
          position={[-0.4, 0.3, 0]}
          rotation={[0, 0, clapperOpen ? 0.45 : 0]}
        >
          <mesh position={[0.4, 0.05, 0]} material={materials.clapperSlate}>
            <boxGeometry args={[0.8, 0.1, 0.04]} />
          </mesh>
          <mesh position={[0.4, 0.05, 0.021]} material={materials.clapperWhiteStripe}>
            <boxGeometry args={[0.2, 0.1, 0.005]} />
          </mesh>
        </group>
      </group>

      {/* Prop 4: Interactive Camera Dolly Rig (Along Floor Track) */}
      <group position={[8.2, -0.05, 1.8]}>
        {/* Floor Dolly Tracks */}
        <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]} material={materials.trackSteel}>
          <boxGeometry args={[0.06, 3.2, 0.04]} />
        </mesh>
        <mesh position={[0.7, 0, 0]} rotation={[Math.PI / 2, 0, 0]} material={materials.trackSteel}>
          <boxGeometry args={[0.06, 3.2, 0.04]} />
        </mesh>

        {/* Rolling Dolly Platform */}
        <group
          position={[0.35, 0.12, dollyForward ? 0.8 : -0.8]}
          onClick={(e) => {
            e.stopPropagation();
            setDollyForward((prev) => !prev);
          }}
        >
          <mesh material={materials.metalBlack}>
            <boxGeometry args={[0.9, 0.08, 0.7]} />
          </mesh>
          {/* Studio Camera Head Mounted on Pedestal */}
          <mesh position={[0, 0.35, 0]} material={materials.signHousing}>
            <boxGeometry args={[0.3, 0.45, 0.6]} />
          </mesh>
          <mesh position={[0, 0.45, 0.35]} rotation={[Math.PI / 2, 0, 0]} material={materials.steelChrome}>
            <cylinderGeometry args={[0.1, 0.14, 0.3, 12]} />
          </mesh>
        </group>
      </group>
    </group>
  );
};
