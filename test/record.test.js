import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  dateKey, loadMoves, loadNights, loadSolved, recentNights, recordNight, recordSolved, saveMoves, streakOf,
} from '../src/record.js';

function fakeStorage(initial) {
  let value = initial;
  return { getItem: () => value, setItem: (_, next) => { value = next; } };
}

test('only the first try of a night counts', () => {
  const storage = fakeStorage(null);
  recordNight(storage, '2026-12-29', 21);
  assert.deepEqual(recordNight(storage, '2026-12-29', 5), { '2026-12-29': 21 });
});

test('damaged records are ignored', () => {
  assert.deepEqual(loadNights(fakeStorage('{oops')), {});
  assert.deepEqual(loadNights(fakeStorage('{"2026-12-29": 9, "x": 1, "2026-12-30": "fast"}')), { '2026-12-29': 9 });
});

test('a streak survives a day not yet played, and a new year, but not a lost night', () => {
  const nights = { '2026-12-29': null, '2026-12-30': 9, '2026-12-31': 12, '2027-01-01': 30 };
  assert.equal(streakOf(nights, new Date(2027, 0, 1)), 3);
  assert.equal(streakOf(nights, new Date(2027, 0, 2)), 3);
  assert.equal(streakOf(nights, new Date(2027, 0, 3)), 0);
  assert.equal(dateKey(new Date(2027, 0, 1, 0, 5)), '2027-01-01');
});

test('the casebook grows, without repeats, and survives damage', () => {
  const storage = fakeStorage(null);
  recordSolved(storage, 'disk');
  recordSolved(storage, 'leak');
  recordSolved(storage, 'disk');
  assert.deepEqual([...loadSolved(storage)], ['disk', 'leak']);
  assert.equal(loadSolved(fakeStorage('{"a": 1}')).size, 0);
  assert.equal(loadSolved(fakeStorage('{oops')).size, 0);
});

test('moves are kept for one night only', () => {
  const storage = fakeStorage(null);
  assert.deepEqual(loadMoves(storage, 'extra', 'tonight'), []);
  saveMoves(storage, 'extra', 'tonight', [['look', 'menu', 'logs']]);
  assert.deepEqual(loadMoves(storage, 'extra', 'tonight'), [['look', 'menu', 'logs']]);
  assert.deepEqual(loadMoves(storage, 'extra', 'tomorrow'), []);
  assert.deepEqual(loadMoves(fakeStorage('{"night": "tonight", "moves": 3}'), 'extra', 'tonight'), []);
});

test('recent nights end today and tell lost ones from those not played', () => {
  const recent = recentNights({ '2026-12-31': null, '2027-01-02': 8 }, new Date(2027, 0, 2), 3);
  assert.deepEqual(recent.map(({ date, minutes }) => [date.getDate(), minutes]), [[31, null], [1, undefined], [2, 8]]);
});
