import assert from 'node:assert/strict';
import { test } from 'node:test';
import { photoFit } from './photo-fit.ts';

test('a photo covers a tall panel and keeps the person in view', () => {
  assert.deepEqual(photoFit({ width: 1000, height: 500 }, { width: 400, height: 800 }, 100), { width: 1600, height: 800, left: -1200 });
  assert.equal(photoFit({ width: 1000, height: 500 }, { width: 400, height: 800 }, 50).left, -600);
  assert.equal(photoFit({ width: 1000, height: 500 }, { width: 400, height: 800 }, 0).left, 0);
});

test('a photo covers a wide panel, and one that has not loaded fills it', () => {
  assert.deepEqual(photoFit({ width: 1000, height: 500 }, { width: 1200, height: 300 }, 100), { width: 1200, height: 600, left: 0 });
  assert.deepEqual(photoFit({ width: 0, height: 0 }, { width: 400, height: 800 }, 80), { width: 400, height: 800, left: 0 });
});
