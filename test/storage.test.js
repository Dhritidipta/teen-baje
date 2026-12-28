import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openStorage } from '../src/storage.js';

test('uses real storage when it is allowed', () => {
  const localStorage = { getItem: () => null, setItem: () => {} };
  assert.equal(openStorage({ localStorage }), localStorage);
});

test('falls back to memory where storage is forbidden', () => {
  const forbidden = { get localStorage() { throw new Error('SecurityError'); } };
  const storage = openStorage(forbidden);
  assert.equal(storage.getItem('a'), null);
  storage.setItem('a', '1');
  assert.equal(storage.getItem('a'), '1');
});
