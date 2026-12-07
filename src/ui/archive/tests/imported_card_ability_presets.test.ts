/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Imported Card Special Ability Preset Expansion — Verification & Sync Test Suite
 *
 * Verifies:
 * 1. Every Special Ability assigned to an active Official card exists in CANONICAL_ABILITY_CATALOG
 *    and appears in CREATION_OFFICIAL_ABILITIES_CATALOG (imported-card preset dropdown).
 * 2. Zero duplicate preset IDs; every preset preserves stable canonical abilityId, trigger, and effectType.
 * 3. Newly added Official presets (ABILITY_FADER_CORRODER, ABILITY_EXECUTIVE_EXEMPTION, ABILITY_STRICT_AUDIT)
 *    are exposed in CreatePlayableCardModal under the expected categories.
 * 4. Saving, reloading from IndexedDB, exporting/importing archive bundles, and converting to engine
 *    CardDefinition preserves the exact stable abilityId for Official presets and null for custom free-text.
 * 5. Multi-ability CardDefinition support and existing Official card assignments remain unchanged.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import {
  CANONICAL_ABILITY_CATALOG,
  CREATION_OFFICIAL_ABILITIES_CATALOG,
  OFFICIAL_ABILITIES_CATALOG,
  NEW_OFFICIAL_ABILITIES_CATALOG,
  ALL_OFFICIAL_ABILITIES_CATALOG,
  EXCLUDED_CREATION_ABILITY_IDS,
} from '../../../engine/abilities';
import { validateImportedCard } from '../../../engine/card_importer';
import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { CreatePlayableCardModal } from '../CreatePlayableCardModal';
import { HistoricalCardArchive, PlayableCardDefinition } from '../types';

function makeArchiveRecord(archiveId: string): HistoricalCardArchive {
  return {
    archiveId,
    originalFileName: `${archiveId}.png`,
    originalFileType: 'image/png',
    originalFileSize: 512,
    originalFileChecksum: `sha256-${archiveId}`,
    originalCreationYear: 2024,
    sourceProvider: 'LOCAL_UPLOAD',
    sourceFolderPath: null,
    sourceDriveFileId: null,
    importedAt: '2026-12-01T00:00:00.000Z',
    classification: 'CARD_ARTWORK',
    userNotes: null,
  };
}

function makeImportedPlayableCard(
  overrides: Partial<PlayableCardDefinition> & { playableCardId: string; archiveId: string }
): PlayableCardDefinition {
  return {
    displayName: 'Imported Test Card',
    variationName: 'Standard Roster',
    cardType: 'INCIDENT',
    rarity: 'UNCOMMON',
    department: 'ADMIN',
    shiftCost: 2,
    attack: 0,
    health: 0,
    maxHealth: 0,
    efficiency: 0,
    stamina: 0,
    maxStamina: 0,
    keywords: [],
    abilityId: null,
    abilityName: null,
    abilityDesc: null,
    flavor: 'Imported card for ability preset verification.',
    isActive: true,
    source: 'IMPORTED',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('Imported Card Special Ability Preset Expansion', () => {
  test('1. Inventory sync guard: every Special Ability on an active Official card exists in CANONICAL_ABILITY_CATALOG and CREATION_OFFICIAL_ABILITIES_CATALOG', () => {
    const activeOfficialCards = OFFICIAL_SET_1_CARDS.filter((c) => c.isActive !== false);
    assert.strictEqual(activeOfficialCards.length, 26, 'Expected 26 active Official Set 1 cards');

    const creationPresetIds = new Set(CREATION_OFFICIAL_ABILITIES_CATALOG.map((p) => p.id));
    const missingFromCanonical: string[] = [];
    const missingFromCreation: string[] = [];
    const distinctOfficialAbilityIds = new Set<string>();

    for (const card of activeOfficialCards) {
      if (!card.abilityId && !card.abilityName) continue;
      assert.ok(
        card.abilityId,
        `Official card ${card.playableCardId} (${card.displayName}) has abilityName "${card.abilityName}" but no abilityId`
      );
      distinctOfficialAbilityIds.add(card.abilityId);

      if (!CANONICAL_ABILITY_CATALOG[card.abilityId]) {
        missingFromCanonical.push(`${card.playableCardId}:${card.abilityId}`);
      }
      if (!creationPresetIds.has(card.abilityId)) {
        missingFromCreation.push(`${card.playableCardId}:${card.abilityId} (${card.abilityName})`);
      }
    }

    assert.strictEqual(distinctOfficialAbilityIds.size, 21, 'Expected 21 distinct Official card abilities');
    assert.deepStrictEqual(
      missingFromCanonical,
      [],
      `Official card abilities missing from CANONICAL_ABILITY_CATALOG: ${missingFromCanonical.join(', ')}`
    );
    assert.deepStrictEqual(
      missingFromCreation,
      [],
      `Official card abilities missing from CREATION_OFFICIAL_ABILITIES_CATALOG: ${missingFromCreation.join(', ')}`
    );
  });

  test('2. No duplicate preset IDs and all presets stay aligned with CANONICAL_ABILITY_CATALOG', () => {
    const seenIds = new Set<string>();
    const validCategories = new Set(['OFFENSIVE', 'DEFENSIVE', 'SUPPORT', 'DISRUPTION']);

    for (const preset of CREATION_OFFICIAL_ABILITIES_CATALOG) {
      assert.strictEqual(
        seenIds.has(preset.id),
        false,
        `Duplicate preset ID detected in CREATION_OFFICIAL_ABILITIES_CATALOG: ${preset.id}`
      );
      seenIds.add(preset.id);

      assert.ok(validCategories.has(preset.category), `Invalid category "${preset.category}" for ${preset.id}`);
      assert.ok(preset.name.trim().length > 0, `Preset ${preset.id} must have a non-empty name`);
      assert.ok(preset.action.trim().length > 0, `Preset ${preset.id} must have a non-empty action`);
      assert.ok(preset.description.trim().length > 0, `Preset ${preset.id} must have a non-empty description`);

      const canonical = CANONICAL_ABILITY_CATALOG[preset.id];
      assert.ok(canonical, `Preset ${preset.id} must exist in CANONICAL_ABILITY_CATALOG`);
      assert.strictEqual(preset.trigger, canonical.trigger, `Trigger mismatch for ${preset.id}`);
      assert.strictEqual(preset.effectType, canonical.effectType, `EffectType mismatch for ${preset.id}`);
    }

    // Frozen historical catalogs remain intact
    assert.strictEqual(OFFICIAL_ABILITIES_CATALOG.length, 25);
    assert.strictEqual(NEW_OFFICIAL_ABILITIES_CATALOG.length, 8);
    assert.strictEqual(ALL_OFFICIAL_ABILITIES_CATALOG.length, 33);
    // Excluded unimplemented no-ops remain excluded
    for (const excludedId of EXCLUDED_CREATION_ABILITY_IDS) {
      assert.strictEqual(seenIds.has(excludedId), false, `${excludedId} must remain excluded`);
    }
  });

  test('3. Newly added Official presets (Fader Corroder, Executive Exemption, Strict Audit Checklist) are present and rendered in CreatePlayableCardModal', () => {
    const expectedAdded = [
      {
        id: 'ABILITY_FADER_CORRODER',
        name: 'Fader Corroder',
        category: 'DISRUPTION',
        description: 'Silence target character and exhaust them.',
      },
      {
        id: 'ABILITY_EXECUTIVE_EXEMPTION',
        name: 'Executive Exemption',
        category: 'SUPPORT',
        description: 'Immediately resolve the front ticket in your Booking Queue, bypassing wait turns.',
      },
      {
        id: 'ABILITY_STRICT_AUDIT',
        name: 'Strict Audit Checklist',
        category: 'DISRUPTION',
        description: 'Opponents must pay +1 Shift to deploy characters.',
      },
    ] as const;

    for (const item of expectedAdded) {
      const preset = CREATION_OFFICIAL_ABILITIES_CATALOG.find((p) => p.id === item.id);
      assert.ok(preset, `Preset ${item.id} must exist in CREATION_OFFICIAL_ABILITIES_CATALOG`);
      assert.strictEqual(preset.name, item.name);
      assert.strictEqual(preset.category, item.category);
      assert.strictEqual(preset.description, item.description);
    }

    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CreatePlayableCardModal, {
        archiveRecord: makeArchiveRecord('arc-modal-check'),
        isOpen: true,
        onClose: () => {},
        onCardCreated: () => {},
      })
    );

    assert.ok(html.includes('value="ABILITY_FADER_CORRODER"'), 'Dropdown must render ABILITY_FADER_CORRODER option');
    assert.ok(html.includes('Fader Corroder'), 'Dropdown must render Fader Corroder label');
    assert.ok(html.includes('value="ABILITY_EXECUTIVE_EXEMPTION"'), 'Dropdown must render ABILITY_EXECUTIVE_EXEMPTION option');
    assert.ok(html.includes('Executive Exemption'), 'Dropdown must render Executive Exemption label');
    assert.ok(html.includes('value="ABILITY_STRICT_AUDIT"'), 'Dropdown must render ABILITY_STRICT_AUDIT option');
    assert.ok(html.includes('Strict Audit Checklist'), 'Dropdown must render Strict Audit Checklist label');
  });

  test('4. Selecting newly added Official presets persists to IndexedDB, survives export/import, and converts to valid engine CardDefinitions', async () => {
    const storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);

    const blobBytes = Buffer.from('fake-png-bytes');
    const archiveBlob = new Blob([blobBytes], { type: 'image/png' });
    const archive: HistoricalCardArchive = {
      ...makeArchiveRecord('arc-preset-persist'),
      originalFileSize: blobBytes.length,
      originalFileChecksum: '3c6ed5fc41c950bf0db531eb22f945467fb8d999f80d82ba27dcc9fd90add54d',
    };
    await storage.saveArchiveRecord(archive, archiveBlob);

    const testCases = [
      {
        playableCardId: 'imp-preset-fader',
        cardType: 'INCIDENT' as const,
        presetId: 'ABILITY_FADER_CORRODER',
      },
      {
        playableCardId: 'imp-preset-exec',
        cardType: 'POLICY' as const,
        presetId: 'ABILITY_EXECUTIVE_EXEMPTION',
      },
      {
        playableCardId: 'imp-preset-audit',
        cardType: 'POLICY' as const,
        presetId: 'ABILITY_STRICT_AUDIT',
      },
    ];

    for (const tc of testCases) {
      const preset = CREATION_OFFICIAL_ABILITIES_CATALOG.find((p) => p.id === tc.presetId)!;
      const card = makeImportedPlayableCard({
        playableCardId: tc.playableCardId,
        archiveId: archive.archiveId,
        displayName: `Imported ${preset.name}`,
        cardType: tc.cardType,
        abilityId: preset.id,
        abilityName: preset.name,
        abilityDesc: preset.description,
      });

      await storage.savePlayableCard(card);

      // Reload directly from IndexedDB
      const reloaded = await storage.getPlayableCard(tc.playableCardId);
      assert.ok(reloaded, `Card ${tc.playableCardId} must reload from IndexedDB`);
      assert.strictEqual(reloaded.abilityId, preset.id);
      assert.strictEqual(reloaded.abilityName, preset.name);
      assert.strictEqual(reloaded.abilityDesc, preset.description);

      // Confirm dropdown restoration match condition used by CreatePlayableCardModal
      assert.strictEqual(
        CREATION_OFFICIAL_ABILITIES_CATALOG.some((a) => a.id === reloaded.abilityId),
        true,
        `Reloaded abilityId ${reloaded.abilityId} must match a preset in dropdown`
      );

      // Convert to engine CardDefinition via CardBridge
      const engineDef = bridge.convertPlayableToEngineCardDefinition(reloaded);
      assert.strictEqual(engineDef.abilities?.length, 1);
      assert.strictEqual(engineDef.abilities![0].abilityId, preset.id);
      assert.strictEqual(engineDef.abilities![0].name, CANONICAL_ABILITY_CATALOG[preset.id].name);
      assert.strictEqual(engineDef.abilities![0].customDescription, preset.description);
    }

    // Export and re-import bundle round-trip
    const bundle = await storage.exportArchiveBundle();
    await storage.clearAll();
    const importRes = await storage.importArchiveBundle(bundle);
    assert.strictEqual(importRes.validation.isValid, true, `Bundle re-import failed: ${importRes.validation.errors.join('; ')}`);

    for (const tc of testCases) {
      const restored = await storage.getPlayableCard(tc.playableCardId);
      assert.ok(restored, `Card ${tc.playableCardId} must survive export/import`);
      assert.strictEqual(restored.abilityId, tc.presetId);
    }
  });

  test('5. Custom free-text abilities preserve abilityId: null and deploy cleanly without breaking validation', async () => {
    const storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();
    const validator = new CardCompatibilityValidator(storage);

    const customCard = makeImportedPlayableCard({
      playableCardId: 'imp-custom-ability-card',
      archiveId: 'arc-custom-1',
      displayName: 'Custom Freelancer',
      cardType: 'CHARACTER',
      attack: 2,
      health: 3,
      maxHealth: 3,
      efficiency: 2,
      stamina: 3,
      maxStamina: 3,
      abilityId: null,
      abilityName: 'Espresso Splash',
      abilityDesc: 'Spills coffee across the patch bay.',
    });

    await storage.savePlayableCard(customCard);
    const reloaded = await storage.getPlayableCard('imp-custom-ability-card');
    assert.ok(reloaded);
    assert.strictEqual(reloaded.abilityId, null);
    assert.strictEqual(reloaded.abilityName, 'Espresso Splash');
    assert.strictEqual(reloaded.abilityDesc, 'Spills coffee across the patch bay.');

    const report = validator.validate(reloaded);
    assert.strictEqual(report.isPlayable, true);
    assert.strictEqual(report.category, 'VALID_PLAYABLE');
    assert.strictEqual(report.engineCardDefinition?.abilities?.length, 0);
    assert.strictEqual((report.engineCardDefinition as any)?.abilityName, 'Espresso Splash');
  });

  test('6. Multi-ability card support and Official Set 1 ability assignments remain unchanged', () => {
    // Engine card importer still supports multiple abilities on a single card
    const multiAbilityRes = validateImportedCard({
      cardId: 'imp-multi-ability-test',
      name: 'Dual-Role Tech',
      cardType: 'CHARACTER',
      rarity: 'RARE',
      shiftCost: 4,
      power: 3,
      stamina: 4,
      abilities: [
        CANONICAL_ABILITY_CATALOG.ABILITY_FADER_CORRODER,
        CANONICAL_ABILITY_CATALOG.ABILITY_EXECUTIVE_EXEMPTION,
      ],
    });
    assert.strictEqual(multiAbilityRes.valid, true);
    assert.strictEqual(multiAbilityRes.cardDefinition?.abilities?.length, 2);
    assert.strictEqual(multiAbilityRes.cardDefinition?.abilities?.[0].abilityId, 'ABILITY_FADER_CORRODER');
    assert.strictEqual(multiAbilityRes.cardDefinition?.abilities?.[1].abilityId, 'ABILITY_EXECUTIVE_EXEMPTION');

    // Verify key Official Set 1 assignments remain untouched
    const byId = new Map(OFFICIAL_SET_1_CARDS.map((c) => [c.playableCardId, c]));
    assert.strictEqual(byId.get('bw-s1-020')?.abilityId, 'ABILITY_FADER_CORRODER');
    assert.strictEqual(byId.get('bw-s1-020')?.abilityName, 'Fader Corroder');
    assert.strictEqual(byId.get('bw-s1-021')?.abilityId, 'ABILITY_BUDGET_REALLOCATION');
    assert.strictEqual(byId.get('bw-s1-021')?.abilityName, 'Shift Help');
    assert.strictEqual(byId.get('bw-s1-023')?.abilityId, 'ABILITY_EXECUTIVE_EXEMPTION');
    assert.strictEqual(byId.get('bw-s1-023')?.abilityName, 'Executive Exemption');
    assert.strictEqual(byId.get('bw-s1-024')?.abilityId, 'ABILITY_STRICT_AUDIT');
    assert.strictEqual(byId.get('bw-s1-024')?.abilityName, 'Strict Audit Checklist');
  });
});
