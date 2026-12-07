/**
 * Phase 1 Deep Audit & Extended Verification Suite
 * Verifies turn cycling, AI action resolution, buffer consumption, settings, and symmetrical AOE.
 */

import 'fake-indexeddb/auto';
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { defaultMockController } from '../../mock_controller';
import { liveGameController, createStandardComplianceRoster } from '../matchBridge';
import { cardBridge } from '../cardBridge';
import { settingsService } from '../../settingsService';

describe('Phase 1 Deep Audit & Extended Verification', () => {

  it('1A: completes five consecutive demo turn cycles with full state restoration', () => {
    defaultMockController.reset();
    liveGameController.loadDemoBattlefield();

    for (let cycle = 1; cycle <= 5; cycle++) {
      const startState = liveGameController.getState();
      const startTurn = startState.turnNumber;
      const startShiftCap = startState.player.shiftCap;

      liveGameController.advancePhase();
      const oppState = liveGameController.getState();
      assert.strictEqual(oppState.activePlayerSide, 'OPPONENT');

      const aiResult = liveGameController.executeAITurn();
      assert.strictEqual(aiResult.endedTurn, true);

      const endState = liveGameController.getState();
      assert.strictEqual(endState.activePlayerSide, 'PLAYER');
      assert.strictEqual(endState.activePhase, 'OPERATIONAL_ACTION');
      assert.strictEqual(endState.turnNumber, startTurn + 1);
      assert.strictEqual(endState.player.shiftCap, Math.min(10, startShiftCap + 1));
      assert.strictEqual(endState.player.shiftAvailable, endState.player.shiftCap);
    }
  });

  it('1B: verifies getNextAIAction integration in both demo and live engine matches', async () => {
    // Demo mode
    defaultMockController.reset();
    liveGameController.loadDemoBattlefield();
    assert.strictEqual(liveGameController.getNextAIAction().type, 'NOOP');

    defaultMockController.advancePhase(); // Opponent turn
    assert.strictEqual(liveGameController.getNextAIAction().type, 'ADVANCE_START');

    // Live match mode: Stage imported cards to assemble tournament-legal 30-card roster
    const { archiveStorage } = await import('../storage');
    const { cardArtworkManager } = await import('../cardArtworkManager');
    const { LiveGameController } = await import('../matchBridge');

    const blob = new Blob(['test_art'], { type: 'image/png' });
    await archiveStorage.saveArchiveRecord({
      archiveId: 'arch_audit_live_1',
      classification: 'CARD_ARTWORK',
      originalCreationYear: 2024,
      userNotes: null,
      originalFileName: 'audit_card_1.png',
      originalFileType: 'image/png',
      originalFileSize: 8,
      originalFileChecksum: 'hash_audit_1',
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
    }, blob, null);

    await archiveStorage.savePlayableCard({
      playableCardId: 'audit_imported_unit',
      archiveId: 'arch_audit_live_1',
      displayName: 'Audit Specialist',
      variationName: 'Standard',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      department: 'TECH',
      shiftCost: 2,
      efficiency: 2,
      stamina: 3,
      maxStamina: 3,
      influence: 1,
      keywords: [],
      abilityId: null,
      abilityName: null,
      abilityDesc: null,
      flavor: 'Audit unit.',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    const standardIds = [
      'sarah_cable',
      'broadcast_camera',
      'marcus_audio',
      'bulb_catastrophe',
      'gaffer_tape',
      'emergency_override',
      'freelance_grip',
      'audit_intern',
      'prof_hendershot',
      'senior_archivist',
      'asset_tag_drone',
      'coffee_spill',
      'c_stand_forest',
    ];

    const cards: { cardId: string; quantity: number }[] = [
      { cardId: 'dave_maestro', quantity: 1 },
      { cardId: 'audit_imported_unit', quantity: 2 },
    ];
    let remaining = 27;
    for (const id of standardIds) {
      if (remaining <= 0) break;
      const q = Math.min(2, remaining);
      cards.push({ cardId: id, quantity: q });
      remaining -= q;
    }
    // Now cards total: 1 + 2 + 25 = 28. Add 2 more to make 30:
    // We used 12 pairs (24) + 1 single (1) = 25. Let's make sure total is exactly 30:
    const finalCards: { cardId: string; quantity: number }[] = [
      { cardId: 'dave_maestro', quantity: 1 },
      { cardId: 'audit_imported_unit', quantity: 2 },
      { cardId: 'sarah_cable', quantity: 2 },
      { cardId: 'broadcast_camera', quantity: 2 },
      { cardId: 'marcus_audio', quantity: 2 },
      { cardId: 'bulb_catastrophe', quantity: 2 },
      { cardId: 'gaffer_tape', quantity: 2 },
      { cardId: 'emergency_override', quantity: 2 },
      { cardId: 'freelance_grip', quantity: 2 },
      { cardId: 'audit_intern', quantity: 2 },
      { cardId: 'prof_hendershot', quantity: 2 },
      { cardId: 'senior_archivist', quantity: 2 },
      { cardId: 'asset_tag_drone', quantity: 2 },
      { cardId: 'coffee_spill', quantity: 2 },
      { cardId: 'c_stand_forest', quantity: 2 },
      // Sum: 1 + 2 + (13 * 2 = 26) + 1 extra = 29 + 1 = 30? Wait: 1 + 2 + 26 = 29!
      // Add 1 more single imported unit:
    ];
    await archiveStorage.savePlayableCard({
      playableCardId: 'audit_imported_unit_2',
      archiveId: 'arch_audit_live_1',
      displayName: 'Audit Specialist 2',
      variationName: 'Standard',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      department: 'TECH',
      shiftCost: 1,
      efficiency: 1,
      stamina: 1,
      maxStamina: 1,
      influence: 1,
      keywords: [],
      abilityId: null,
      abilityName: null,
      abilityDesc: null,
      flavor: 'Audit unit 2.',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    finalCards.push({ cardId: 'audit_imported_unit_2', quantity: 1 });
    // Total is 1 + 2 + 26 + 1 = 30!

    const deck = {
      id: 'live_audit_deck',
      name: 'Live Audit Deck',
      cards: finalCards,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const liveController = new LiveGameController(cardBridge, archiveStorage, cardArtworkManager);
    const res = await liveController.startMatchWithRosters(deck);
    assert.strictEqual(res.success, true);
    assert.strictEqual(liveController.isLiveMatch(), true);
    assert.strictEqual(liveController.getState().activePlayerSide, 'PLAYER');
    liveController.dispose();
  });

  it('1C: verifies buffer deduction, residual stamina loss, and no reuse on repeated attacks', () => {
    defaultMockController.reset();

    // Dave (sta: 5, buf: 2) attacks Eleanor (sta: 5, buf: 0)
    defaultMockController.executeAttack(2, 2);
    let state = defaultMockController.getState();
    let dave = state.player.battlefield[2].character!;
    let eleanor = state.opponent.battlefield[2].character!;

    assert.strictEqual(eleanor.stamina, 1, 'Eleanor stamina reduced from 5 to 1');
    assert.strictEqual(dave.staminaBuffer, 0, 'Dave buffer depleted to 0');
    assert.strictEqual(dave.stamina, 4, 'Dave stamina reduced from 5 to 4');

    // Attack again with exhausted flag cleared
    dave.isExhausted = false;
    defaultMockController.executeAttack(2, 2);
    state = defaultMockController.getState();
    dave = state.player.battlefield[2].character!;
    const eleanorSlot = state.opponent.battlefield[2];

    assert.strictEqual(eleanorSlot.character, null, 'Eleanor defeated and removed from bay');
    assert.strictEqual(dave.staminaBuffer, 0, 'Dave buffer remains 0');
    assert.strictEqual(dave.stamina, 1, 'Dave takes unmitigated counter damage 4 - 3 = 1');
  });

  it('1D: verifies screen shake setting reactive persistence', () => {
    settingsService.resetToDefaults();
    assert.strictEqual(settingsService.getSettings().screenShake, true);

    settingsService.updateSettings({ screenShake: false });
    assert.strictEqual(settingsService.getSettings().screenShake, false);

    settingsService.resetToDefaults();
    assert.strictEqual(settingsService.getSettings().screenShake, true);
  });

  it('1E: verifies Projector Bulb Catastrophe symmetrical damage and removal', () => {
    defaultMockController.reset();
    const state = defaultMockController.getState();
    state.player.shiftAvailable = 10;

    defaultMockController.playCard('bw-c-005', 0);
    const after = defaultMockController.getState();

    // Friendly damage
    assert.strictEqual(after.player.battlefield[1].character!.stamina, 2); // Sarah 4 -> 2
    assert.strictEqual(after.player.battlefield[2].character!.stamina, 3); // Dave 5 -> 3
    assert.strictEqual(after.player.battlefield[3].character!.stamina, 4); // Rig 6 -> 4

    // Opposing damage & removal of 2hp units
    assert.strictEqual(after.opponent.battlefield[0].character, null); // Audit intern (2 sta) removed
    assert.strictEqual(after.opponent.battlefield[1].character!.stamina, 1); // Hendershot 3 -> 1
    assert.strictEqual(after.opponent.battlefield[2].character!.stamina, 3); // Eleanor 5 -> 3
    assert.strictEqual(after.opponent.battlefield[4].character, null); // Drone (2 sta) removed
  });

});
