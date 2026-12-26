import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clock, scrubTimes } from './scrub-time.ts';

test('a player shows elapsed and remaining time that add up, also past the end and before the length is known', () => {
  assert.equal(clock(3725), '1:02:05');
  assert.deepEqual(scrubTimes(61.9, 200.4), { elapsed: '1:01', remaining: '-2:19' });
  assert.deepEqual(scrubTimes(999, 200), { elapsed: '3:20', remaining: '-0:00' });
  assert.deepEqual(scrubTimes(0, 0), { elapsed: '0:00', remaining: '' });
  assert.deepEqual(scrubTimes(NaN, 10), { elapsed: '0:00', remaining: '-0:10' });
});
