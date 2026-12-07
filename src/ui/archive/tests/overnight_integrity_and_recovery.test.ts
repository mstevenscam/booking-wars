/**
 * Overnight Work Packages E/G/H regression tests: saved-deck recovery safety,
 * storage failure fallback, CardView icon mapping.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  SavedDeckService, MemoryKeyValueStore,
  SAVED_DECKS_STORAGE_KEY, SAVED_DECKS_RECOVERY_KEY,
} from '../savedDeckService';
import { getIconComponent } from '../../components/CardView';
import { Sparkles, UserCheck, Key, CalendarX, Cable, Radio, AlertTriangle } from 'lucide-react';

describe('Saved roster recovery (WP-G)', () => {
  test('corrupt JSON is preserved verbatim in recovery archive, not discarded', () => {
    const store = new MemoryKeyValueStore();
    const raw = '{"version":1,"decks":[{"id":"x"';
    store.setItem(SAVED_DECKS_STORAGE_KEY, raw);
    const svc = new SavedDeckService(store);
    const decks = svc.getAllDecks();
    assert.ok(decks.length >= 1, 'default roster loaded');
    const backups = svc.getRecoveryBackups();
    assert.equal(backups.length, 1);
    assert.equal(backups[0].rawContent, raw);
    assert.equal(backups[0].reason, 'CORRUPT_JSON');
  });

  test('unsupported future schema is backed up and NOT overwritten in storage', () => {
    const store = new MemoryKeyValueStore();
    const raw = JSON.stringify({ version: 999, decks: [{ id: 'd1', name: 'Future', cards: [] }] });
    store.setItem(SAVED_DECKS_STORAGE_KEY, raw);
    const svc = new SavedDeckService(store);
    svc.getAllDecks();
    assert.equal(store.getItem(SAVED_DECKS_STORAGE_KEY), raw);
    assert.equal(svc.getRecoveryBackups()[0].reason, 'UNSUPPORTED_VERSION');
  });

  test('repeated loads of corrupt data never erase earlier recovery backups', () => {
    const store = new MemoryKeyValueStore();
    store.setItem(SAVED_DECKS_STORAGE_KEY, 'not json {{');
    const svc = new SavedDeckService(store);
    svc.getAllDecks();
    const first = svc.getRecoveryBackups()[0];
    store.setItem(SAVED_DECKS_STORAGE_KEY, 'second corrupt <<');
    new SavedDeckService(store).getAllDecks();
    const all = new SavedDeckService(store).getRecoveryBackups();
    assert.ok(all.length >= 2);
    assert.ok(all.some(b => b.id === first.id && b.rawContent === 'not json {{'));
  });

  test('malformed deck entries are isolated; valid decks survive', () => {
    const store = new MemoryKeyValueStore();
    store.setItem(SAVED_DECKS_STORAGE_KEY, JSON.stringify({
      version: 1,
      decks: [
        { id: 'good', name: 'Good', cards: [{ cardId: 'a', quantity: 1 }] },
        null, 42, { name: 'no id' },
      ],
    }));
    const svc = new SavedDeckService(store);
    assert.ok(svc.getAllDecks().some(d => d.id === 'good'));
  });

  test('throwing storage backend falls back to memory without crashing', () => {
    const bad = {
      getItem() { throw new Error('denied'); },
      setItem() { throw new Error('denied'); },
      removeItem() { throw new Error('denied'); },
    };
    const svc = new SavedDeckService(bad as any);
    assert.doesNotThrow(() => svc.getAllDecks());
    assert.doesNotThrow(() => svc.getRecoveryBackups());
  });

  test('card entries with invalid ids/quantities are sanitized or explicitly rejected without persisting', () => {
    const svc = new SavedDeckService(new MemoryKeyValueStore());
    const rejected = svc.saveDeck({
      name: 'T',
      cards: [{ cardId: '', quantity: 1 }, { cardId: 'ok', quantity: 99 }] as any,
    });
    assert.strictEqual(rejected.success, false);
    assert.ok(rejected.validationErrors && rejected.validationErrors.some(e => e.includes('2-copy')));
    assert.ok(rejected.cards.every(c => c.cardId.trim() !== ''));

    const validRes = svc.saveDeck({
      name: 'T Valid',
      cards: [{ cardId: '', quantity: 1 }, { cardId: 'ok', quantity: 2 }] as any,
    });
    assert.strictEqual(validRes.success, true);
    assert.ok(validRes.cards.every(c => c.cardId.trim() !== ''));
    assert.ok(validRes.cards.every(c => c.quantity >= 1 && c.quantity <= 2));
  });
});

describe('CardView icon mapping (WP-E)', () => {
  test('missing-art fallback icons map to intended Lucide components', () => {
    assert.equal(getIconComponent('UserCheck'), UserCheck);
    assert.equal(getIconComponent('Key'), Key);
    assert.equal(getIconComponent('CalendarX'), CalendarX);
    assert.equal(getIconComponent('Cable'), Cable);
    assert.equal(getIconComponent('Radio'), Radio);
    assert.equal(getIconComponent('AlertTriangle'), AlertTriangle);
  });
  test('unknown icon names degrade to Sparkles', () => {
    assert.equal(getIconComponent('NopeNotAnIcon'), Sparkles);
  });
});
