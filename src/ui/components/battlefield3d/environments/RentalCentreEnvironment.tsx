/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * 3D Themed Environment: Rental Centre (RENTAL_CENTRE)
 *
 * Implements the busy equipment depot & booking cage:
 * - Industrial wire mesh security cage partition.
 * - Heavy-duty warehouse pallet shelving with orange crossbeams & blue uprights.
 * - Molded Pelican flight cases with ribbed lids and silver latches.
 * - Pegboard with hanging coiled patch cables and adapters.
 * - Checkout clipboard dock with service request forms.
 * - Overhead dual fluorescent industrial luminaire.
 */

import React, { useMemo, useEffect } from 'react';
import * as THREE from 'three';

export const RentalCentreEnvironment: React.FC = () => {
  const materials = useMemo(() => ({
    cageWire: new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.6,
      metalness: 0.25,
      wireframe: true,
    }),
    cageFrame: new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.5,
      metalness: 0.25,
    }),
    shelfUprightBlue: new THREE.MeshStandardMaterial({
      color: '#1d4ed8',
      roughness: 0.4,
      metalness: 0.2,
    }),
    shelfBeamOrange: new THREE.MeshStandardMaterial({
      color: '#ea580c',
      roughness: 0.4,
      metalness: 0.2,
    }),
    shelfDeckPlywood: new THREE.MeshStandardMaterial({
      color: '#78350f',
      roughness: 0.85,
      metalness: 0.1,
    }),
    pelicanBlack: new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.85,
      metalness: 0.1,
    }),
    pelicanOlive: new THREE.MeshStandardMaterial({
      color: '#365314',
      roughness: 0.85,
      metalness: 0.1,
    }),
    silverLatch: new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.3,
      metalness: 0.25,
    }),
    pegboard: new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.7,
      metalness: 0.2,
    }),
    cableBlack: new THREE.MeshStandardMaterial({
      color: '#020617',
      roughness: 0.9,
    }),
    fluorescentFixture: new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.35,
      metalness: 0.25,
    }),
    fluorescentTube: new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: new THREE.Color('#f8fafc'),
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.1,
    }),
    clipboardWood: new THREE.MeshStandardMaterial({
      color: '#92400e',
      roughness: 0.7,
    }),
    paperWhite: new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.9,
    }),
  }), []);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [materials]);

  return (
    <group name="rental-centre-environment" position={[0, 0, 0]}>
      {/* 1. Wire Mesh Security Cage Partition (Back Wall) */}
      <group position={[0, 3.5, -6.2]}>
        {/* Outer Frame */}
        <mesh position={[0, 3.8, 0]} material={materials.cageFrame}>
          <boxGeometry args={[22, 0.15, 0.15]} />
        </mesh>
        <mesh position={[0, -3.8, 0]} material={materials.cageFrame}>
          <boxGeometry args={[22, 0.15, 0.15]} />
        </mesh>
        {[-11, -5.5, 0, 5.5, 11].map((x) => (
          <mesh key={`cage-post-${x}`} position={[x, 0, 0]} material={materials.cageFrame}>
            <boxGeometry args={[0.15, 7.8, 0.15]} />
          </mesh>
        ))}

        {/* Wire mesh infill screens (reduced segments 18x24 -> 6x8 for GPU frame budget) */}
        {[-8.25, -2.75, 2.75, 8.25].map((x) => (
          <mesh key={`cage-mesh-${x}`} position={[x, 0, 0]} material={materials.cageWire}>
            <planeGeometry args={[5.3, 7.5, 6, 8]} />
          </mesh>
        ))}
      </group>

      {/* 2. Heavy-Duty Pallet Shelving Rack (Left Flank) */}
      <group position={[-8.8, 2.8, -0.5]} rotation={[0, 0.3, 0]}>
        {/* 4 Blue Uprights */}
        {[
          [-1.2, 0, -0.6], [1.2, 0, -0.6],
          [-1.2, 0, 0.6], [1.2, 0, 0.6],
        ].map(([ux, uy, uz], idx) => (
          <mesh key={`upright-${idx}`} position={[ux, uy, uz]} material={materials.shelfUprightBlue}>
            <boxGeometry args={[0.12, 6.0, 0.12]} />
          </mesh>
        ))}

        {/* 3 Tier Shelves with Orange Beams and Plywood Decks */}
        {[-1.8, 0.2, 2.2].map((sy) => (
          <group key={`shelf-tier-${sy}`} position={[0, sy, 0]}>
            {/* Front & Back Orange Crossbeams */}
            <mesh position={[0, 0, -0.6]} material={materials.shelfBeamOrange}>
              <boxGeometry args={[2.5, 0.12, 0.08]} />
            </mesh>
            <mesh position={[0, 0, 0.6]} material={materials.shelfBeamOrange}>
              <boxGeometry args={[2.5, 0.12, 0.08]} />
            </mesh>
            {/* Plywood Deck */}
            <mesh position={[0, 0.05, 0]} material={materials.shelfDeckPlywood}>
              <boxGeometry args={[2.4, 0.04, 1.15]} />
            </mesh>
          </group>
        ))}

        {/* Equipment Cases stored on shelves */}
        {/* Bottom Shelf Cases */}
        <group position={[-0.4, -1.5, 0]}>
          <mesh castShadow material={materials.pelicanBlack}>
            <boxGeometry args={[0.9, 0.45, 0.7]} />
          </mesh>
          <mesh position={[0, 0.05, 0.36]} material={materials.silverLatch}>
            <boxGeometry args={[0.15, 0.08, 0.03]} />
          </mesh>
        </group>
        <group position={[0.5, -1.52, 0]}>
          <mesh castShadow material={materials.pelicanOlive}>
            <boxGeometry args={[0.7, 0.4, 0.6]} />
          </mesh>
        </group>

        {/* Middle Shelf Cases */}
        <group position={[0.1, 0.5, 0]}>
          <mesh castShadow material={materials.pelicanOlive}>
            <boxGeometry args={[1.2, 0.45, 0.8]} />
          </mesh>
          <mesh position={[-0.3, 0.05, 0.41]} material={materials.silverLatch}>
            <boxGeometry args={[0.12, 0.08, 0.03]} />
          </mesh>
          <mesh position={[0.3, 0.05, 0.41]} material={materials.silverLatch}>
            <boxGeometry args={[0.12, 0.08, 0.03]} />
          </mesh>
        </group>
      </group>

      {/* 3. Wall Pegboard with Hanging Cables (Right Flank) */}
      <group position={[8.8, 3.2, -1.2]} rotation={[0, -0.35, 0]}>
        {/* Pegboard backer */}
        <mesh receiveShadow material={materials.pegboard}>
          <boxGeometry args={[3.2, 3.8, 0.06]} />
        </mesh>
        {/* Hanging coiled patch cables */}
        {[-0.8, 0, 0.8].map((hx, idx) => (
          <group key={`hook-${idx}`} position={[hx, 0.5 - idx * 0.4, 0.12]}>
            <mesh material={materials.silverLatch}>
              <boxGeometry args={[0.04, 0.04, 0.16]} />
            </mesh>
            <mesh position={[0, -0.4, 0.08]} rotation={[0, 0, 0]} material={materials.cableBlack}>
              <torusGeometry args={[0.32, 0.04, 8, 20]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* 4. Overhead Industrial Fluorescent Luminaire */}
      <group position={[0, 7.0, 0]}>
        {/* Reflector fixture */}
        <mesh material={materials.fluorescentFixture}>
          <boxGeometry args={[8.0, 0.15, 0.6]} />
        </mesh>
        {/* Dual fluorescent tubes */}
        <mesh position={[0, -0.1, -0.15]} rotation={[0, 0, Math.PI / 2]} material={materials.fluorescentTube}>
          <cylinderGeometry args={[0.04, 0.04, 7.6, 12]} />
        </mesh>
        <mesh position={[0, -0.1, 0.15]} rotation={[0, 0, Math.PI / 2]} material={materials.fluorescentTube}>
          <cylinderGeometry args={[0.04, 0.04, 7.6, 12]} />
        </mesh>
      </group>

      {/* 5. Checkout Clipboard & Inspection Ledge */}
      <group position={[7.2, 0.15, 2.6]} rotation={[-0.2, -0.4, 0.1]}>
        <mesh material={materials.clipboardWood}>
          <boxGeometry args={[0.6, 0.85, 0.03]} />
        </mesh>
        <mesh position={[0, 0.02, 0.02]} material={materials.paperWhite}>
          <boxGeometry args={[0.5, 0.75, 0.01]} />
        </mesh>
        <mesh position={[0, 0.38, 0.03]} material={materials.silverLatch}>
          <boxGeometry args={[0.22, 0.08, 0.03]} />
        </mesh>
      </group>
    </group>
  );
};
