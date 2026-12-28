import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dateKey, loadNights, loadSolved, recordNight, recordSolved, streakOf } from '../src/record.js';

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
