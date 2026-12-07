/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * 3D Themed Environment: Film Soundstage (FILM_STUDIO)
 *
 * Implements an authentic production film studio soundstage:
 * - Acoustic foam soundproofing wedge panels on back wall.
 * - Heavy-duty overhead steel pipe lighting truss with C-clamps.
 * - Dual directional spotlights (warm amber key light, cool blue rim light).
 * - Black and yellow diagonal hazard floor perimeter markings.
 * - Staged roadie flight cases with chrome ball corners and latches.
 * - Coiled heavy rubber feeder cables on the studio concrete floor.
 */

import React, { useMemo, useEffect } from 'react';
import * as THREE from 'three';

export const SoundstageEnvironment: React.FC = () => {
  const materials = useMemo(() => ({
    foamWall: new THREE.MeshStandardMaterial({
      color: '#111827',
      roughness: 0.95,
      metalness: 0.05,
    }),
    foamWedge: new THREE.MeshStandardMaterial({
      color: '#1f2937',
      roughness: 0.9,
      metalness: 0.1,
    }),
    steelTruss: new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.45,
      metalness: 0.25,
    }),
    chromeHardware: new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.3,
      metalness: 0.25,
    }),
    hazardBlack: new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.8,
    }),
    hazardYellow: new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.6,
      emissive: new THREE.Color('#713f12'),
      emissiveIntensity: 0.2,
    }),
    flightCaseBody: new THREE.MeshStandardMaterial({
      color: '#090d16',
      roughness: 0.7,
      metalness: 0.2,
    }),
    flightCaseTrim: new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.35,
      metalness: 0.25,
    }),
    rubberCable: new THREE.MeshStandardMaterial({
      color: '#020617',
      roughness: 0.9,
      metalness: 0.1,
    }),
    spotlightHousing: new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.5,
      metalness: 0.25,
    }),
    spotlightLensWarm: new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: new THREE.Color('#fef08a'),
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.1,
    }),
    spotlightLensBlue: new THREE.MeshStandardMaterial({
      color: '#93c5fd',
      emissive: new THREE.Color('#93c5fd'),
      emissiveIntensity: 1.2,
      roughness: 0.2,
      metalness: 0.1,
    }),
  }), []);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [materials]);

  return (
    <group name="soundstage-environment" position={[0, 0, 0]}>
      {/* 1. Acoustic Foam Back Wall */}
      <group position={[0, 3.5, -6.5]}>
        {/* Flat wall backing */}
        <mesh receiveShadow material={materials.foamWall}>
          <boxGeometry args={[24, 8, 0.4]} />
        </mesh>

        {/* Acoustic wedge panel grid accents */}
        {[-8, -4, 0, 4, 8].map((x) => (
          <group key={`foam-col-${x}`} position={[x, 0, 0.25]}>
            {[-2, 0, 2].map((y) => (
              <mesh key={`foam-wedge-${x}-${y}`} position={[0, y, 0]} material={materials.foamWedge}>
                <boxGeometry args={[2.8, 1.4, 0.15]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* 2. Overhead Steel Lighting Grid Truss */}
      <group position={[0, 7.2, -1]}>
        {/* Main longitudinal pipe runners */}
        <mesh position={[0, 0, -2]} rotation={[0, 0, Math.PI / 2]} material={materials.steelTruss}>
          <cylinderGeometry args={[0.08, 0.08, 22, 16]} />
        </mesh>
        <mesh position={[0, 0, 2]} rotation={[0, 0, Math.PI / 2]} material={materials.steelTruss}>
          <cylinderGeometry args={[0.08, 0.08, 22, 16]} />
        </mesh>

        {/* Cross brace struts */}
        {[-8, -4, 0, 4, 8].map((x) => (
          <mesh key={`truss-cross-${x}`} position={[x, 0, 0]} rotation={[Math.PI / 2, 0, 0]} material={materials.steelTruss}>
            <cylinderGeometry args={[0.06, 0.06, 4, 12]} />
          </mesh>
        ))}

        {/* Spotlight 1: Key Warm Studio Spotlight (Top-Right) */}
        <group position={[5.5, -0.4, 0]} rotation={[0.4, -0.5, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={materials.spotlightHousing}>
            <cylinderGeometry args={[0.3, 0.45, 0.8, 16]} />
          </mesh>
          <mesh position={[0, 0, 0.41]} material={materials.spotlightLensWarm}>
            <circleGeometry args={[0.28, 16]} />
          </mesh>
        </group>

        {/* Spotlight 2: Cool Rim Spotlight (Top-Left) */}
        <group position={[-5.5, -0.4, 0]} rotation={[0.4, 0.5, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={materials.spotlightHousing}>
            <cylinderGeometry args={[0.3, 0.45, 0.8, 16]} />
          </mesh>
          <mesh position={[0, 0, 0.41]} material={materials.spotlightLensBlue}>
            <circleGeometry args={[0.28, 16]} />
          </mesh>
        </group>
      </group>

      {/* 3. Hazard Floor Perimeter Stripes (Framing Arena Plinth) */}
      <group position={[0, -0.08, 0]}>
        {/* Left perimeter hazard curb */}
        <group position={[-7.5, 0, 0]}>
          <mesh material={materials.hazardYellow}>
            <boxGeometry args={[0.35, 0.04, 7.8]} />
          </mesh>
          {[-3, -1.5, 0, 1.5, 3].map((z) => (
            <mesh key={`hz-stripe-l-${z}`} position={[0, 0.01, z]} material={materials.hazardBlack}>
              <boxGeometry args={[0.36, 0.04, 0.4]} />
            </mesh>
          ))}
        </group>

        {/* Right perimeter hazard curb */}
        <group position={[7.5, 0, 0]}>
          <mesh material={materials.hazardYellow}>
            <boxGeometry args={[0.35, 0.04, 7.8]} />
          </mesh>
          {[-3, -1.5, 0, 1.5, 3].map((z) => (
            <mesh key={`hz-stripe-r-${z}`} position={[0, 0.01, z]} material={materials.hazardBlack}>
              <boxGeometry args={[0.36, 0.04, 0.4]} />
            </mesh>
          ))}
        </group>
      </group>

      {/* 4. Heavy-Duty Roadie Flight Cases */}
      {/* Left Staged Flight Case */}
      <group position={[-8.5, 0.55, 1.2]} rotation={[0, 0.15, 0]}>
        <mesh castShadow receiveShadow material={materials.flightCaseBody}>
          <boxGeometry args={[1.4, 1.1, 1.0]} />
        </mesh>
        {/* Aluminum Corner Edging */}
        <mesh material={materials.flightCaseTrim}>
          <boxGeometry args={[1.44, 0.06, 1.04]} />
        </mesh>
        <mesh position={[0, 0.45, 0]} material={materials.flightCaseTrim}>
          <boxGeometry args={[1.44, 0.06, 1.04]} />
        </mesh>
        {/* Chrome Ball Corner Caps */}
        {[
          [-0.7, 0.55, -0.5], [0.7, 0.55, -0.5],
          [-0.7, 0.55, 0.5], [0.7, 0.55, 0.5],
        ].map(([cx, cy, cz], idx) => (
          <mesh key={`corner-l-${idx}`} position={[cx, cy, cz]} material={materials.chromeHardware}>
            <sphereGeometry args={[0.07, 8, 8]} />
          </mesh>
        ))}
      </group>

      {/* Right Staged Flight Case Stack */}
      <group position={[8.4, 0.4, -0.8]} rotation={[0, -0.22, 0]}>
        {/* Bottom Case */}
        <mesh castShadow receiveShadow material={materials.flightCaseBody}>
          <boxGeometry args={[1.5, 0.8, 1.1]} />
        </mesh>
        <mesh material={materials.flightCaseTrim}>
          <boxGeometry args={[1.54, 0.05, 1.14]} />
        </mesh>
        {/* Top Case stacked on top */}
        <group position={[0.1, 0.65, 0]} rotation={[0, 0.08, 0]}>
          <mesh castShadow receiveShadow material={materials.flightCaseBody}>
            <boxGeometry args={[1.2, 0.5, 0.9]} />
          </mesh>
          <mesh material={materials.flightCaseTrim}>
            <boxGeometry args={[1.24, 0.04, 0.94]} />
          </mesh>
        </group>
      </group>

      {/* 5. Coiled Heavy Feeder Cables on Floor */}
      <group position={[-7.2, -0.06, -2.5]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={materials.rubberCable}>
          <torusGeometry args={[0.65, 0.08, 8, 24]} />
        </mesh>
      </group>
      <group position={[7.3, -0.06, 2.8]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={materials.rubberCable}>
          <torusGeometry args={[0.5, 0.07, 8, 24]} />
        </mesh>
      </group>
    </group>
  );
};
