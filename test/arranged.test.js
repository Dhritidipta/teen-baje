import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrangedFromHash, arrangedToHash, cleanArranged } from '../src/arranged.js';
import { FAULTS } from '../src/faults.js';
import { applyFix, startGame } from '../src/game.js';
import { createArranged, createIncident } from '../src/incident.js';

const night = {
  seed: 12, faultId: 'certificate', root: 'payments', from: 'Zoya', opening: 'मैंने कुछ नहीं किया 🙈', closing: 'Ours ran out on Diwali.',
};

test('a night survives the trip through a link, in any script', () => {
  assert.match(arrangedToHash(night), /^#arranged=[\w-]+$/);
  assert.deepEqual(arrangedFromHash(arrangedToHash(night)), night);
});

test('nights that cannot be played are refused, and the rest is made safe', () => {
  assert.equal(cleanArranged(null), null);
  assert.equal(cleanArranged({ ...night, faultId: 'toString' }), null);
  assert.equal(cleanArranged({ ...night, root: 'maps' }), null);
  for (const hash of ['', '#night=3', '#arranged=%%', '#arranged=e30']) assert.equal(arrangedFromHash(hash), null, hash);
  const cleaned = cleanArranged({ ...night, seed: 'x', from: '  ', opening: 7, closing: 'a'.repeat(9999) });
  assert.deepEqual([cleaned.seed, cleaned.from, cleaned.opening, cleaned.closing.length], [0, 'A friend', '', 280]);
});

test('every kind of trouble can be arranged wherever it can happen, and be solved there', () => {
  for (const [faultId, { where, fixes }] of Object.entries(FAULTS)) {
    for (const root of where) {
      const incident = createArranged({ ...night, faultId, root });
      assert.deepEqual([incident.faultId, incident.root], [faultId, root]);
      assert.deepEqual(incident.chat[0], { who: 'Zoya', text: night.opening });
      assert.equal(applyFix(startGame(incident), root, fixes[0]).outcome, 'fixed');
    }
  }
});

test('without a message the chat starts as usual', () => {
  const quiet = createArranged({ ...night, opening: '' });
  assert.deepEqual(quiet.chat, createIncident(12, 'certificate', 'payments').chat);
});
