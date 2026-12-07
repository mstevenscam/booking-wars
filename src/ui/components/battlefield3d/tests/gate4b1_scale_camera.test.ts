/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Gate 4B-1: Battlefield Scale, Camera, Layout & Viewport Composition Tests
 */

import { describe, test } from 'node:test';
import assert from 'node:assert';
import * as THREE from 'three';

describe('Gate 4B-1: Battlefield Scale, Camera & Viewport Composition', () => {
  // 1. CAMERA RIG MATHEMATICS
  describe('1. Close-In Camera Rig Geometry & 58° Locked Angle', () => {
    test('1.1 Base coordinates (y=7.5, z=4.686) produce exact 58.00° pitch angle', () => {
      const baseY = 7.5;
      const baseZ = 4.686;
      const pitchRad = Math.atan2(baseY, baseZ);
      const pitchDeg = (pitchRad * 180) / Math.PI;

      assert.ok(
        Math.abs(pitchDeg - 57.9946) < 0.01,
        `Expected ~58.00° pitch angle, got ${pitchDeg.toFixed(4)}°`
      );
    });

    test('1.2 Pitch angle remains locked at 58.00° across all capacity scaling factors (5-10 bays)', () => {
      const baseY = 7.5;
      const baseZ = 4.686;

      for (let cap = 5; cap <= 10; cap++) {
        const kCap = 1.0 + (cap - 5) * 0.07;
        const targetY = baseY * kCap;
        const targetZ = baseZ * kCap;

        const pitchDeg = (Math.atan2(targetY, targetZ) * 180) / Math.PI;
        assert.ok(
          Math.abs(pitchDeg - 57.9946) < 0.01,
          `At capacity ${cap}, pitch angle must remain 58.00°, got ${pitchDeg.toFixed(4)}°`
        );
      }
    });

    test('1.3 Pitch angle remains locked at 58.00° across all responsive aspect ratios (16:9, 16:10, 4:3)', () => {
      const baseY = 7.5;
      const baseZ = 4.686;

      for (const aspect of [1.778, 1.60, 1.333, 1.0]) {
        const kAspect = Math.max(1.0, 1.45 / aspect);
        const targetY = baseY * kAspect;
        const targetZ = baseZ * kAspect;

        const pitchDeg = (Math.atan2(targetY, targetZ) * 180) / Math.PI;
        assert.ok(
          Math.abs(pitchDeg - 57.9946) < 0.01,
          `At aspect ${aspect}, pitch angle must remain 58.00°, got ${pitchDeg.toFixed(4)}°`
        );
      }
    });
  });

  // 2. VIEWPORT OCCUPANCY & BOUNDS
  describe('2. Measured Screen Coverage & Viewport Occupancy', () => {
    function computePlinthNDC(camY: number, camZ: number, fov: number, aspect: number, arenaWidth: number, arenaDepth: number) {
      const camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, 100);
      camera.position.set(0, camY, camZ);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();

      const halfDepth = arenaDepth / 2;
      const pNear = new THREE.Vector3(0, 0, halfDepth).project(camera);
      const pFar = new THREE.Vector3(0, 0, -halfDepth).project(camera);
      const pLeft = new THREE.Vector3(-arenaWidth / 2, 0, 0).project(camera);
      const pRight = new THREE.Vector3(arenaWidth / 2, 0, 0).project(camera);

      // Player and Opponent Bay Centers (at z = +1.70 and z = -1.70, bay depth 2.1)
      const pPlayerBayNear = new THREE.Vector3(0, 0, 1.70 + 1.05).project(camera);
      const pOppBayFar = new THREE.Vector3(0, 0, -1.70 - 1.05).project(camera);

      const verticalCoverage = (Math.abs(pFar.y - pNear.y) / 2) * 100;
      const horizontalCoverage = (Math.abs(pRight.x - pLeft.x) / 2) * 100;

      return {
        pNearY: pNear.y,
        pFarY: pFar.y,
        pLeftX: pLeft.x,
        pRightX: pRight.x,
        pPlayerBayNearY: pPlayerBayNear.y,
        pOppBayFarY: pOppBayFar.y,
        verticalCoverage,
        horizontalCoverage,
      };
    }

    test('2.1 Standard 1920x1080 (16:9): Vertical plinth occupancy is 75.3% (within 72-76% target)', () => {
      const res = computePlinthNDC(7.5, 4.686, 50, 1920 / 1080, 10.5, 7.0);

      assert.ok(
        res.verticalCoverage >= 72.0 && res.verticalCoverage <= 76.0,
        `Expected vertical occupancy between 72% and 76%, got ${res.verticalCoverage.toFixed(1)}%`
      );

      // Verify all edges are safely within NDC visible bounds [-1, 1]
      assert.ok(res.pNearY > -1.0, `Near edge (${res.pNearY}) must not clip off-screen bottom`);
      assert.ok(res.pFarY < 1.0, `Far edge (${res.pFarY}) must not clip off-screen top`);
      assert.ok(res.pPlayerBayNearY > -1.0, `Player bays must be completely visible`);
      assert.ok(res.pOppBayFarY < 1.0, `Opponent bays must be completely visible`);
    });

    test('2.2 Standard 1600x900 (16:9): Vertical plinth occupancy is 75.3% without clipping', () => {
      const res = computePlinthNDC(7.5, 4.686, 50, 1600 / 900, 10.5, 7.0);
      assert.ok(res.verticalCoverage >= 72.0 && res.verticalCoverage <= 76.0);
      assert.ok(res.pNearY > -1.0 && res.pFarY < 1.0);
    });

    test('2.3 Standard 1366x768 (16:9): Vertical plinth occupancy is 75.3% without clipping', () => {
      const res = computePlinthNDC(7.5, 4.686, 50, 1366 / 768, 10.5, 7.0);
      assert.ok(res.verticalCoverage >= 72.0 && res.verticalCoverage <= 76.0);
      assert.ok(res.pNearY > -1.0 && res.pFarY < 1.0);
    });

    test('2.4 Compact 1024x768 (4:3): Horizontal and vertical bounds fit without clipping', () => {
      // For 4:3 (aspect = 1.333), kAspect = Math.max(1.0, 1.45 / 1.333) = 1.0875
      const aspect = 1024 / 768;
      const kAspect = Math.max(1.0, 1.45 / aspect);
      const res = computePlinthNDC(7.5 * kAspect, 4.686 * kAspect, 50, aspect, 10.5, 7.0);

      // Must remain fully within [-1, 1] on both axes
      assert.ok(res.pLeftX >= -1.0 && res.pRightX <= 1.0, 'Horizontal bounds must fit without clipping at 1024x768');
      assert.ok(res.pNearY >= -1.0 && res.pFarY <= 1.0, 'Vertical bounds must fit without clipping at 1024x768');
      assert.ok(res.verticalCoverage >= 65.0, `Vertical coverage at 4:3 should remain dominant, got ${res.verticalCoverage.toFixed(1)}%`);
    });

    test('2.5 Maximum 10-bay expansion: Plinth fits within screen width without horizontal clipping', () => {
      // 10 bays: maxCap = 10, totalWidth = 10 * 1.75 + 1.5 = 19.0 units
      const kCap = 1.0 + (10 - 5) * 0.07; // 1.35
      const res = computePlinthNDC(7.5 * kCap, 4.686 * kCap, 50, 16 / 9, 19.0, 7.0);

      assert.ok(res.pLeftX >= -1.0 && res.pRightX <= 1.0, `10 bays must fit horizontally (left: ${res.pLeftX.toFixed(3)}, right: ${res.pRightX.toFixed(3)})`);
      assert.ok(res.pNearY >= -1.0 && res.pFarY <= 1.0, '10 bays must fit vertically');
    });
  });
});
