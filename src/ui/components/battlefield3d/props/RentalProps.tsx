/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Rental Centre Interactive Cosmetic Props (Easter Eggs)
 *
 * 1. Desk Call Bell: Click depresses plunger with tactile spring bounce.
 * 2. Barcode Scanner: Click flashes red laser plane across desk.
 * 3. Cable Reel: Click spins the spool drum.
 * 4. Ticket Tag Dispenser: Click dispenses and retracts service paper ticket.
 *
 * Guaranteed: Pure visual animation, zero audio, no state mutation.
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import * as THREE from 'three';

export const RentalProps: React.FC = () => {
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const scheduleReset = (cb: () => void, ms: number) => {
    const id = setTimeout(() => {
      timersRef.current.delete(id);
      cb();
    }, ms);
    timersRef.current.add(id);
  };
  // Prop 1: Desk Call Bell Depress
  const [bellDepressed, setBellDepressed] = useState(false);

  // Prop 2: Barcode Laser Flash
  const [laserActive, setLaserActive] = useState(false);

  // Prop 3: Cable Reel Drum Rotation
  const [reelAngle, setReelAngle] = useState(0);

  // Prop 4: Ticket Dispense Pop
  const [ticketOut, setTicketOut] = useState(false);

  const materials = useMemo(() => ({
    bellBrass: new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.3,
      metalness: 0.25,
    }),
    bellBaseBlack: new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.7,
      metalness: 0.2,
    }),
    scannerBody: new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.5,
      metalness: 0.15,
    }),
    scannerLaser: new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: new THREE.Color('#ef4444'),
      emissiveIntensity: 1.8,
      transparent: true,
      opacity: 0.85,
    }),
    reelOrange: new THREE.MeshStandardMaterial({
      color: '#ea580c',
      roughness: 0.4,
      metalness: 0.15,
    }),
    dispenserRed: new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.4,
      metalness: 0.15,
    }),
    ticketPaper: new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.9,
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
    <group name="rental-interactive-props">
      {/* Prop 1: Service Desk Call Bell (Right Front Plinth Ledge) */}
      <group
        position={[6.8, 0.08, 1.8]}
        onClick={(e) => {
          e.stopPropagation();
          setBellDepressed(true);
          scheduleReset(() => setBellDepressed(false), 220);
        }}
      >
        {/* Base Plate */}
        <mesh material={materials.bellBaseBlack}>
          <cylinderGeometry args={[0.22, 0.25, 0.04, 16]} />
        </mesh>
        {/* Brass Dome */}
        <mesh position={[0, 0.07, 0]} material={materials.bellBrass}>
          <sphereGeometry args={[0.18, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
        {/* Plunger Button */}
        <mesh position={[0, bellDepressed ? 0.17 : 0.22, 0]} material={materials.bellBrass}>
          <cylinderGeometry args={[0.03, 0.03, 0.08, 8]} />
        </mesh>
      </group>

      {/* Prop 2: Barcode Hand Scanner (Holstered on Left Ledge) */}
      <group
        position={[-6.8, 0.22, 1.6]}
        rotation={[0.3, 0.6, -0.2]}
        onClick={(e) => {
          e.stopPropagation();
          setLaserActive(true);
          scheduleReset(() => setLaserActive(false), 380);
        }}
      >
        {/* Scanner Body */}
        <mesh material={materials.scannerBody}>
          <boxGeometry args={[0.14, 0.25, 0.35]} />
        </mesh>
        <mesh position={[0, -0.15, -0.05]} rotation={[0.4, 0, 0]} material={materials.scannerBody}>
          <cylinderGeometry args={[0.04, 0.04, 0.28, 8]} />
        </mesh>

        {/* Laser Beam Flash Plane */}
        {laserActive && (
          <group position={[0, 0, 0.6]} rotation={[-0.2, 0, 0]}>
            <mesh material={materials.scannerLaser}>
              <planeGeometry args={[0.8, 1.2]} />
            </mesh>
          </group>
        )}
      </group>

      {/* Prop 3: Industrial Cable Reel (Floor Left) */}
      <group
        position={[-8.4, 0.45, -2.2]}
        rotation={[0, reelAngle, 0]}
        onClick={(e) => {
          e.stopPropagation();
          setReelAngle((prev) => prev + Math.PI / 2);
        }}
      >
        {/* Outer Flanges */}
        <mesh position={[0, 0, -0.3]} rotation={[Math.PI / 2, 0, 0]} material={materials.reelOrange}>
          <cylinderGeometry args={[0.45, 0.45, 0.05, 16]} />
        </mesh>
        <mesh position={[0, 0, 0.3]} rotation={[Math.PI / 2, 0, 0]} material={materials.reelOrange}>
          <cylinderGeometry args={[0.45, 0.45, 0.05, 16]} />
        </mesh>
        {/* Central Drum Core */}
        <mesh rotation={[Math.PI / 2, 0, 0]} material={materials.bellBaseBlack}>
          <cylinderGeometry args={[0.2, 0.2, 0.55, 16]} />
        </mesh>
      </group>

      {/* Prop 4: Red Metal Ticket Tag Dispenser (Right Plinth Corner) */}
      <group
        position={[7.8, 0.28, 0.2]}
        rotation={[0, -0.5, 0]}
        onClick={(e) => {
          e.stopPropagation();
          setTicketOut(true);
          scheduleReset(() => setTicketOut(false), 600);
        }}
      >
        {/* Dispenser Canister Shell */}
        <mesh material={materials.dispenserRed}>
          <cylinderGeometry args={[0.24, 0.24, 0.35, 16]} />
        </mesh>
        {/* Dispensed Ticket Strip */}
        <mesh
          position={[0, ticketOut ? 0.35 : 0.18, 0.2]}
          rotation={[0.3, 0, 0]}
          material={materials.ticketPaper}
        >
          <boxGeometry args={[0.15, ticketOut ? 0.3 : 0.05, 0.01]} />
        </mesh>
      </group>
    </group>
  );
};
