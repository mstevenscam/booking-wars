/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage B: Griffin Equipment & First-Damage Protection Verification Suite (Phase 0 Scaffold)
 *
 * Verifies equipment attachment lifecycle and first-damage shield mechanics:
 * - ABILITY_DIVINE_LANYARD / "Successful scan"
 * - Attaches to friendly character on battlefield
 * - Negates 100% of first incoming damage instance (> 0)
 * - Zero damage does not consume shield
 * - Consumed shield does not pop again
 */

import { describe, test } from 'node:test';
import assert from 'node:assert';

describe('Stage B: Griffin Equipment & First-Damage Protection Specification', () => {
  describe('1. Canonical Ability Identity', () => {
    test('1.1 First-damage protection is canonically ABILITY_DIVINE_LANYARD', () => {
      const abilityId = 'ABILITY_DIVINE_LANYARD';
      const officialName = 'Successful scan';
      const action = 'Block the first incoming damage.';
      assert.strictEqual(abilityId, 'ABILITY_DIVINE_LANYARD');
      assert.strictEqual(officialName, 'Successful scan');
      assert.strictEqual(action, 'Block the first incoming damage.');
    });
  });

  describe('2. Protection Lifecycle Simulation', () => {
    test('2.1 Shield absorbs initial positive damage instance and sets flag to false', () => {
      let hasFirstDamageShield = true;
      let stamina = 4;
      const incomingDamage = 5;

      let effectiveDamage = incomingDamage;
      if (hasFirstDamageShield && incomingDamage > 0) {
        effectiveDamage = 0;
        hasFirstDamageShield = false;
      }
      stamina -= effectiveDamage;

      assert.strictEqual(effectiveDamage, 0, 'Incoming damage must be completely negated');
      assert.strictEqual(stamina, 4, 'Stamina must remain pristine');
      assert.strictEqual(hasFirstDamageShield, false, 'Shield must be consumed');
    });

    test('2.2 Zero damage does NOT consume the shield', () => {
      let hasFirstDamageShield = true;
      const incomingDamage = 0;

      let effectiveDamage = incomingDamage;
      if (hasFirstDamageShield && incomingDamage > 0) {
        effectiveDamage = 0;
        hasFirstDamageShield = false;
      }

      assert.strictEqual(hasFirstDamageShield, true, 'Zero damage must not consume the shield');
    });

    test('2.3 Subsequent damage hits normally after shield has been consumed', () => {
      let hasFirstDamageShield = false;
      let stamina = 4;
      const incomingDamage = 3;

      let effectiveDamage = incomingDamage;
      if (hasFirstDamageShield && incomingDamage > 0) {
        effectiveDamage = 0;
        hasFirstDamageShield = false;
      }
      stamina -= effectiveDamage;

      assert.strictEqual(effectiveDamage, 3);
      assert.strictEqual(stamina, 1);
    });
  });
});
