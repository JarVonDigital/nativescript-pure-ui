import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arriveDelayMs, shakeOffsets } from './feeling.ts';
import { STAGGER_MAX_MS } from './motion.ts';

test('rows arrive 40 ms apart, capped', () => {
  assert.deepEqual([0, 1, 2].map(arriveDelayMs), [0, 40, 80]);
  assert.equal(arriveDelayMs(50), STAGGER_MAX_MS);
});

test('a shake reaches 9 pt, shrinks and ends still', () => {
  const x = shakeOffsets();
  assert.equal(Math.max(...x.map(Math.abs)), 9);
  assert.deepEqual([x[0], x.at(-1)], [0, 0]);
  const size = x.slice(1, -1).map(Math.abs);
  assert.deepEqual(size, [...size].sort((a, b) => b - a));
});
