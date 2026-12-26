import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reach } from './deck-stops.ts';

test('a block pulls against its width, or its height up to the tallest', () => {
  assert.equal(reach('y', 300, 900), 500);
  assert.equal(reach('x', 900, 100), 900);
});
