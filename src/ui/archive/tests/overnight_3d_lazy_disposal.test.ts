/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Overnight Pre-Visual Release Readiness — Work Package D Regression Suite
 *
 * Verifies:
 * 1. BattlefieldScreen lazy-loads Battlefield3DCanvas via React.lazy + React.Suspense,
 *    keeping the 2D board default without eagerly pulling three/@react-three/fiber.
 * 2. BattlefieldScreen cleans up dead imports and tracks component setTimeout IDs via timersRef.
 * 3. cardTextureGenerator enforces bounded LRU eviction + .dispose() on equipmentTextureCache,
 *    bounded eviction on imageElementCache, { once: true } listeners, and disposeAllCardTextures().
 * 4. 3D material lifecycle fixes:
 *    - DamageBadge3D disposes useMemo materials on unmount.
 *    - TacticalBaySocket hoists static shared materials to module scope (zero per-mount allocations).
 *    - TabletopPlinth removes the 4 dead unused bay materials and disposes active materials on unmount.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { BattlefieldScreen } from '../../screens/BattlefieldScreen';
import {
  getEquipmentCanvasTexture,
  getMinionCanvasTexture,
  disposeMinionTexture,
  disposeAllCardTextures,
  getTextureCacheSizes,
  MAX_EQUIPMENT_TEXTURES,
  MAX_IMAGE_ELEMENTS,
} from '../../components/battlefield3d/utils/cardTextureGenerator';
import type { VisualGameState, GameViewCard, AttachedEquipmentView } from '../../types';

function makeMockVisualState(): VisualGameState {
  const makeSlots = () =>
    Array.from({ length: 5 }, (_, idx) => ({
      slotIndex: idx,
      character: null,
    }));
  return {
    turnNumber: 1,
    activePlayerId: 'player',
    activePhase: 'OPERATIONAL_ACTION',
    battlefieldTheme: 'FILM_STUDIO',
    winnerId: null,
    combatLog: [],
    recentCombatLog: [],
    ticketQueue: [],
    queue: [],
    pendingDecision: null,
    player: {
      id: 'player',
      name: 'Player Supervisor',
      morale: 20,
      maxMorale: 20,
      shiftAvailable: 3,
      shiftMaximum: 3,
      deckCount: 20,
      breakroomCount: 0,
      hand: [],
      battlefield: makeSlots(),
      maxBattlefieldCapacity: 5,
      activePolicy: null,
    },
    opponent: {
      id: 'opponent',
      name: 'AI Supervisor',
      morale: 20,
      maxMorale: 20,
      shiftAvailable: 3,
      shiftMaximum: 3,
      deckCount: 20,
      breakroomCount: 0,
      hand: [],
      battlefield: makeSlots(),
      maxBattlefieldCapacity: 5,
      activePolicy: null,
    },
  } as unknown as VisualGameState;
}

describe('Overnight Work Package D — Lazy 3D Arena & GPU Resource Disposal', () => {
  describe('1. Lazy-Loaded Optional 3D Arena & BattlefieldScreen Cleanup', () => {
    const screenPath = path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx');
    const screenSrc = fs.readFileSync(screenPath, 'utf8');

    test('1.1 BattlefieldScreen uses React.lazy + React.Suspense for Battlefield3DCanvas and avoids barrel import', () => {
      assert.ok(
        screenSrc.includes("React.lazy(() =>") &&
          screenSrc.includes("import('../components/battlefield3d/Battlefield3DCanvas')"),
        'Battlefield3DCanvas must be loaded via React.lazy dynamic import'
      );
      assert.ok(
        screenSrc.includes('<React.Suspense'),
        'Battlefield3DCanvas must be wrapped in React.Suspense inside the 3D viewMode branch'
      );
      assert.ok(
        !screenSrc.includes("from '../components/battlefield3d'"),
        'BattlefieldScreen must not import from the battlefield3d barrel (which pulls Three.js into the 2D entry chunk)'
      );
    });

    test('1.2 Dead unused imports (BattlefieldDioramas) are removed, CardView is only imported when actively rendered, and timersRef tracks setTimeout calls', () => {
      assert.ok(
        !screenSrc.includes("from '../components/BattlefieldDioramas'"),
        'Unused BattlefieldDioramas import must be removed from BattlefieldScreen'
      );
      if (screenSrc.includes("from '../components/CardView'")) {
        assert.ok(
          screenSrc.includes('<CardView'),
          'CardView import in BattlefieldScreen must be actively rendered (Story Victory reward showcase)'
        );
      }
      assert.ok(
        screenSrc.includes('timersRef') &&
          screenSrc.includes('timersRef.current.forEach((id) => globalThis.clearTimeout(id))') &&
          screenSrc.includes('clearAllTrackedTimers()'),
        'BattlefieldScreen must track and clear pending setTimeout IDs on unmount and match change'
      );
    });

    test('1.3 Default viewMode remains 2D and 3D branch renders cleanly inside ErrorBoundary + Suspense', () => {
      const state = makeMockVisualState();
      const markup2D = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state,
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
        })
      );
      assert.ok(markup2D.includes('PLAYER DISPATCH'), 'Default viewMode must render 2D board');
      assert.ok(!markup2D.includes('Loading 3D Arena'), 'Default 2D render must not mount 3D Suspense fallback');

      const markup3D = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state,
          initialViewMode: '3D',
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
        })
      );
      assert.ok(markup3D.includes('battlefield-3d-canvas'), '3D viewMode must render 3D canvas container / Suspense boundary');
      assert.ok(markup3D.includes('toggle-view-mode-button'), '3D viewMode must keep 2D/3D toggle button');
    });
  });

  describe('2. cardTextureGenerator Bounded LRU Eviction & GPU Texture Disposal', () => {
    test('2.1 Bounded LRU eviction disposes oldest equipment CanvasTextures when exceeding MAX_EQUIPMENT_TEXTURES', () => {
      // Provide minimal DOM Canvas + Image shim in Node test environment
      const prevDocument = (globalThis as any).document;
      const prevImage = (globalThis as any).Image;

      const makeMockCtx = () => ({
        clearRect: () => {},
        createLinearGradient: () => ({ addColorStop: () => {} }),
        createRadialGradient: () => ({ addColorStop: () => {} }),
        fillRect: () => {},
        strokeRect: () => {},
        save: () => {},
        restore: () => {},
        beginPath: () => {},
        roundRect: () => {},
        clip: () => {},
        drawImage: () => {},
        arc: () => {},
        fill: () => {},
        stroke: () => {},
        fillText: () => {},
      });

      (globalThis as any).document = {
        createElement: (tag: string) => {
          if (tag === 'canvas') {
            return {
              width: 0,
              height: 0,
              getContext: () => makeMockCtx(),
            };
          }
          return {};
        },
      };
      (globalThis as any).Image = class MockImage {
        crossOrigin = '';
        src = '';
        complete = false;
        naturalWidth = 0;
        listeners: Record<string, Array<{ fn: () => void; once: boolean }>> = {};
        addEventListener(type: string, fn: () => void, opts?: { once?: boolean }) {
          this.listeners[type] = this.listeners[type] || [];
          this.listeners[type].push({ fn, once: Boolean(opts?.once) });
        }
      };

      try {
        disposeAllCardTextures();
        assert.deepEqual(getTextureCacheSizes(), { minion: 0, equipment: 0, images: 0 });

        let firstDisposed = false;
        const firstTex = getEquipmentCanvasTexture({
          id: 'eq_0',
          name: 'Gear 0',
          attackBonus: 1,
          healthBonus: 1,
          imageUrl: '/art/eq_0.png',
        } as AttachedEquipmentView);
        assert.ok(firstTex, 'Must create first equipment CanvasTexture');
        const origDispose = firstTex!.dispose.bind(firstTex!);
        firstTex!.dispose = () => {
          firstDisposed = true;
          origDispose();
        };

        // Allocate up to MAX_EQUIPMENT_TEXTURES (total = 64)
        for (let i = 1; i < MAX_EQUIPMENT_TEXTURES; i++) {
          getEquipmentCanvasTexture({
            id: `eq_${i}`,
            name: `Gear ${i}`,
            attackBonus: 1,
            healthBonus: 0,
            imageUrl: `/art/eq_${i}.png`,
          } as AttachedEquipmentView);
        }
        assert.equal(getTextureCacheSizes().equipment, MAX_EQUIPMENT_TEXTURES);
        assert.equal(firstDisposed, false, 'Oldest texture must not be disposed before capacity is exceeded');

        // Allocate one more (65th) -> should evict and dispose eq_0
        getEquipmentCanvasTexture({
          id: 'eq_overflow',
          name: 'Gear Overflow',
          attackBonus: 2,
          healthBonus: 2,
          imageUrl: '/art/eq_overflow.png',
        } as AttachedEquipmentView);

        assert.equal(
          getTextureCacheSizes().equipment,
          MAX_EQUIPMENT_TEXTURES,
          'Equipment texture cache size must remain bounded at MAX_EQUIPMENT_TEXTURES'
        );
        assert.equal(firstDisposed, true, 'Evicted oldest equipment texture must have .dispose() called');

        // Verify imageElementCache stays bounded at MAX_IMAGE_ELEMENTS
        for (let i = 0; i < MAX_IMAGE_ELEMENTS + 20; i++) {
          getEquipmentCanvasTexture({
            id: `eq_img_${i}`,
            name: `Gear Img ${i}`,
            imageUrl: `/art/unique_${i}.png`,
          } as AttachedEquipmentView);
        }
        assert.equal(
          getTextureCacheSizes().images,
          MAX_IMAGE_ELEMENTS,
          'Image element cache must remain bounded at MAX_IMAGE_ELEMENTS'
        );

        // Verify minion texture creation & full teardown via disposeAllCardTextures()
        let minionDisposed = false;
        const minionTex = getMinionCanvasTexture(
          {
            id: 'm_1',
            name: 'Test Minion',
            cardType: 'CHARACTER',
            department: 'TECH',
            shiftCost: 2,
            efficiency: 2,
            stamina: 3,
          } as GameViewCard,
          true
        );
        assert.ok(minionTex, 'Must create minion CanvasTexture');
        minionTex!.dispose = () => {
          minionDisposed = true;
        };

        disposeMinionTexture('m_1');
        assert.equal(minionDisposed, true, 'disposeMinionTexture must dispose the texture');

        // Re-create and test disposeAllCardTextures
        let batchMinionDisposed = false;
        const m2 = getMinionCanvasTexture(
          {
            id: 'm_2',
            name: 'Test Minion 2',
            cardType: 'CHARACTER',
            department: 'ADMIN',
            shiftCost: 1,
            efficiency: 1,
            stamina: 2,
          } as GameViewCard,
          false
        );
        m2!.dispose = () => {
          batchMinionDisposed = true;
        };

        disposeAllCardTextures();
        assert.equal(batchMinionDisposed, true, 'disposeAllCardTextures must dispose active minion textures');
        assert.deepEqual(
          getTextureCacheSizes(),
          { minion: 0, equipment: 0, images: 0 },
          'disposeAllCardTextures must empty all 3 caches'
        );
      } finally {
        (globalThis as any).document = prevDocument;
        (globalThis as any).Image = prevImage;
      }
    });
  });

  describe('3. 3D Component Material Lifecycle & Dead Material Removal', () => {
    test('3.1 DamageBadge3D disposes its per-instance materials on unmount', () => {
      const src = fs.readFileSync(
        path.resolve(process.cwd(), 'src/ui/components/battlefield3d/vfx/DamageBadge3D.tsx'),
        'utf8'
      );
      assert.ok(
        src.includes('materials.backing.dispose()') &&
          src.includes('materials.rim.dispose()') &&
          src.includes('materials.labelFace?.dispose()'),
        'DamageBadge3D must dispose backing, rim, and labelFace materials in useEffect cleanup'
      );
    });

    test('3.2 TacticalBaySocket hoists shared static materials to module scope', () => {
      const src = fs.readFileSync(
        path.resolve(process.cwd(), 'src/ui/components/battlefield3d/TacticalBaySocket.tsx'),
        'utf8'
      );
      const moduleMaterialsIdx = src.indexOf('const materials = {');
      const componentIdx = src.indexOf('export const TacticalBaySocket');
      assert.ok(
        moduleMaterialsIdx !== -1 && moduleMaterialsIdx < componentIdx,
        'TacticalBaySocket static materials must be hoisted to module scope above the component'
      );
    });

    test('3.3 TabletopPlinth removes the 4 dead unused bay materials and disposes active materials on unmount', () => {
      const src = fs.readFileSync(
        path.resolve(process.cwd(), 'src/ui/components/battlefield3d/TabletopPlinth.tsx'),
        'utf8'
      );
      for (const deadKey of ['bayEmpty', 'bayOccupied', 'bayHovered', 'baySelected']) {
        assert.ok(!src.includes(deadKey), `TabletopPlinth must not allocate dead unused material: ${deadKey}`);
      }
      assert.ok(
        src.includes('Object.values(materials).forEach((m) => m.dispose())'),
        'TabletopPlinth must dispose its active materials on unmount'
      );
    });
  });
});
