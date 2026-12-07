import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import { CardView } from '../../components/CardView';
import { ArchivePasswordGate } from '../../components/ArchivePasswordGate';
import { GameViewCard } from '../../types';

const EXHAUSTED_CHARACTER_FIXTURE: GameViewCard = {
  id: 'test-char-1',
  templateId: 'bw-s1-001',
  name: 'Avery Chen, Floor Coordinator',
  cardType: 'CHARACTER',
  rarity: 'RARE',
  department: 'TECH',
  shiftCost: 5,
  attack: 3,
  efficiency: 3,
  stamina: 4,
  maxStamina: 4,
  staminaBuffer: 0,
  isExhausted: true,
  isSupervisor: true,
  isGuard: true,
  isBuffered: false,
  isSilenced: false,
  isWorkStudy: false,
  isUnique: false,
  keywords: ['Front Desk Guard'],
  abilityName: 'Work BFF',
  abilityDesc: 'Friendly characters gain +1/+1 this turn.',
  equipment: [],
} as unknown as GameViewCard;

describe('Card Inspection & Archive Password Gate', () => {
  test('Exhausted CardView preserves ON BREAK badge without full-card blackout overlay', () => {
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CardView, {
        card: EXHAUSTED_CHARACTER_FIXTURE,
        size: 'large',
      })
    );
    assert.ok(html.includes('data-testid="card-exhausted-badge"'));
    assert.ok(html.includes('ON BREAK'));
    assert.ok(!html.includes('bg-slate-950/80'), 'Full-card blackout overlay must be removed');
    assert.ok(html.includes('Avery Chen, Floor Coordinator'));
    assert.ok(html.includes('Work BFF'));
  });

  test('ArchivePasswordGate blocks protected content when locked and mounts children when unlocked', () => {
    const lockedHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(ArchivePasswordGate, {
        isUnlocked: false,
        onUnlock: () => {},
        children: React.createElement('div', { 'data-testid': 'protected-archive-child' }, 'Secret Archive'),
      })
    );
    assert.ok(lockedHtml.includes('data-testid="archive-password-gate"'));
    assert.ok(!lockedHtml.includes('protected-archive-child'));
    assert.ok(!lockedHtml.includes('8044'), 'Password must never appear in rendered UI');

    const unlockedHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(ArchivePasswordGate, {
        isUnlocked: true,
        onUnlock: () => {},
        children: React.createElement('div', { 'data-testid': 'protected-archive-child' }, 'Secret Archive'),
      })
    );
    assert.ok(!unlockedHtml.includes('data-testid="archive-password-gate"'));
    assert.ok(unlockedHtml.includes('protected-archive-child'));
  });

  test('ArchivePasswordGate never uses persistent browser storage', () => {
    const gateSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/components/ArchivePasswordGate.tsx'),
      'utf8'
    );
    const codeOnly = gateSource.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
    assert.ok(!codeOnly.includes('localStorage'));
    assert.ok(!codeOnly.includes('sessionStorage'));
    assert.ok(!codeOnly.includes('indexedDB'));
  });
});
