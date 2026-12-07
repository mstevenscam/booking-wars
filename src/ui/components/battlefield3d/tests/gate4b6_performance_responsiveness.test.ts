/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Gate 4B-6: Performance Scaling & Multi-Viewport Responsiveness Suite
 */

import { describe, test } from 'node:test';
import assert from 'node:assert';
import { QualityManager, QUALITY_CONFIGS } from '../qualityManager';
import { calculateCameraRigParameters } from '../CameraRig';

describe('Gate 4B-6: Performance Scaling & Multi-Viewport Responsiveness', () => {
  test('1. QualityManager initial state and tiered configurations', () => {
    const qm = new QualityManager('HIGH');
    assert.strictEqual(qm.getTier(), 'HIGH');
    assert.deepStrictEqual(qm.getConfig(), QUALITY_CONFIGS.HIGH);
    assert.strictEqual(qm.getConfig().shadows, true);
    assert.strictEqual(qm.getConfig().propsEnabled, true);
    assert.strictEqual(qm.getConfig().shadowMapSize, 1024);
  });

  test('2. QualityManager graceful tier degradation on frame stutter', () => {
    const qm = new QualityManager('HIGH');

    // Feed 7 slow frames (delta 33.3ms / ~30 FPS) - threshold is 8
    for (let i = 0; i < 7; i++) {
      qm.reportFrameDelta(33.3);
    }
    assert.strictEqual(qm.getTier(), 'HIGH');

    // 8th slow frame degrades to MEDIUM
    qm.reportFrameDelta(33.3);
    assert.strictEqual(qm.getTier(), 'MEDIUM');
    assert.strictEqual(qm.getConfig().shadowMapSize, 512);

    // Another 8 slow frames degrades to LOW
    for (let i = 0; i < 8; i++) {
      qm.reportFrameDelta(35.0);
    }
    assert.strictEqual(qm.getTier(), 'LOW');
    assert.strictEqual(qm.getConfig().shadows, false);
    assert.strictEqual(qm.getConfig().propsEnabled, false);
  });

  test('3. QualityManager tier recovery on sustained 60 FPS execution', () => {
    const qm = new QualityManager('LOW');

    // Feed 180 consecutive fast frames (16.0ms / 62.5 FPS)
    for (let i = 0; i < 180; i++) {
      qm.reportFrameDelta(16.0);
    }
    assert.strictEqual(qm.getTier(), 'MEDIUM');

    // Another 180 fast frames steps up to HIGH
    for (let i = 0; i < 180; i++) {
      qm.reportFrameDelta(16.0);
    }
    assert.strictEqual(qm.getTier(), 'HIGH');
  });

  test('4. Dynamic 5 to 10 bay capacity camera calculations', () => {
    // 5 bays baseline
    const cam5 = calculateCameraRigParameters(5);
    assert.ok(cam5.cameraZ > 3.0 && cam5.cameraZ < 6.0, '5-bay camera Z within range');
    assert.ok(cam5.cameraY > 6.0 && cam5.cameraY < 9.0, '5-bay camera Y within range');

    // 8 bays intermediate
    const cam8 = calculateCameraRigParameters(8);
    assert.ok(cam8.cameraZ >= cam5.cameraZ, '8-bay camera moves back smoothly');

    // 10 bays full capacity
    const cam10 = calculateCameraRigParameters(10);
    assert.ok(cam10.cameraZ > cam8.cameraZ, '10-bay camera accommodates full width');
    assert.ok(cam10.cameraY >= cam8.cameraY, '10-bay camera raises slightly for high angle');
  });

  test('5. Multi-viewport aspect ratio framing validation', () => {
    const viewports = [
      { name: '1920x1080 (16:9)', w: 1920, h: 1080, aspect: 16 / 9 },
      { name: '1600x900 (16:9)', w: 1600, h: 900, aspect: 16 / 9 },
      { name: '1366x768 (16:9)', w: 1366, h: 768, aspect: 1366 / 768 },
      { name: '1024x768 (4:3)', w: 1024, h: 768, aspect: 4 / 3 },
    ];

    for (const vp of viewports) {
      // Calculate responsive camera parameters from CameraRig algorithm
      const params = calculateCameraRigParameters(5, vp.aspect);
      const vFovRad = (50 * Math.PI) / 180;
      const visibleHeightAtPlinth = 2 * params.cameraY * Math.tan(vFovRad / 2);
      const visibleWidthAtPlinth = visibleHeightAtPlinth * vp.aspect;

      // Arena depth is 7.0 units; must fit in visible height (with margin for hero trays)
      assert.ok(visibleHeightAtPlinth > 6.5, `${vp.name} visible height (${visibleHeightAtPlinth.toFixed(2)}) accommodates plinth`);

      // 5-bay arena width accommodates responsive aspect ratio
      assert.ok(visibleWidthAtPlinth > 10.0, `${vp.name} visible width (${visibleWidthAtPlinth.toFixed(2)}) accommodates 5 bays`);
    }
  });
});
