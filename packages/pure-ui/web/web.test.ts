import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { Rect } from '../src/look/frame.ts';

// ../src/look imports without extensions, as the apps' bundlers like it. Node needs them.
registerHooks({ resolve: (name, context, next) => next(name === './look' ? './look.ts' : name, context) });
const { bubbleCorners, bubbleRun } = await import('../src/look/chat.ts');
const { frameLayout, keepPlace, pictureHeight, wordsUnder } = await import('../src/look/frame.ts');
const { lookVars } = await import('../src/look/look.ts');
const { ASK_WAVE, barHeights, ringTicks } = await import('../src/look/marks.ts');
const { letGo, newPush, pullLook, pullNeedle, pullSpeed, pulled } = await import('../src/look/pull.ts');
const { wholeWords } = await import('./whole-words.ts');

const SHAPES: Record<string, { width: number; height: number; duo?: boolean; mac?: boolean; halfOpen?: boolean }> = {
  iPhone: { width: 402, height: 874 },
  'iPhone sideways': { width: 874, height: 402 },
  'long iPhone': { width: 440, height: 956 },
  'long iPhone sideways': { width: 956, height: 440 },
  'Duo closed': { width: 466, height: 678, duo: true },
  'Duo closed sideways': { width: 678, height: 466, duo: true },
  'Duo open': { width: 951, height: 669, duo: true },
  'Duo half open': { width: 951, height: 669, duo: true, halfOpen: true },
  'Duo open turned': { width: 669, height: 951, duo: true },
  'Duo half open turned': { width: 669, height: 951, duo: true, halfOpen: true },
  'iPad upright': { width: 834, height: 1194 },
  'iPad sideways': { width: 1194, height: 834 },
  'iPad window': { width: 700, height: 834 },
  'small Mac window': { width: 620, height: 560, mac: true },
  'Mac window at 950': { width: 950, height: 700, mac: true },
  web: { width: 1280, height: 832 },
};
const right = (r: Rect) => r.x + r.width;
const bottom = (r: Rect) => r.y + r.height;
const overlap = (a: Rect, b: Rect) => a.x < right(b) && b.x < right(a) && a.y < bottom(b) && b.y < bottom(a);
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.0005, `${a} is not ${b}`);

test('keeps a hyphenated word whole and leaves other dashes alone', () => {
  assert.equal(wholeWords('Spring tune-up'), 'Spring tune-\u2060up');
  assert.equal(wholeWords('A - B'), 'A - B');
});

test('frameLayout keeps every part on screen and apart', () => {
  for (const [name, shape] of Object.entries(SHAPES)) {
    const l = frameLayout(shape);
    for (const r of [l.picture, l.grown, l.list, ...(l.detail ? [l.detail] : [])]) {
      assert.ok(r.width > 200 && r.x >= 0 && right(r) <= shape.width && bottom(r) <= shape.height, name);
    }
    if (l.mode === 'beside') assert.ok(!overlap(l.picture, l.list), name);
    if (l.detail) assert.ok(!overlap(l.grown, l.detail), name);
    if (l.detail && l.mode === 'beside') assert.ok(!overlap(l.list, l.detail), name);
  }
});

test('frameLayout picks the menu by room and leaves the fold clear', () => {
  const menu = (name: string) => frameLayout(SHAPES[name]).menu;
  assert.deepEqual(['iPhone', 'iPhone sideways', 'Duo closed', 'iPad upright', 'iPad sideways', 'small Mac window', 'Mac window at 950'].map(menu),
    ['bar', 'rail', 'rail', 'bar', 'text', 'rail', 'text']);
  const l = frameLayout(SHAPES['Duo half open']);
  assert.ok(right(l.picture) < 475.5 - 20 && l.list.x > 475.5 + 20);
});

test('the picture follows the finger and keeps the same first row through a fold', () => {
  assert.deepEqual([pictureHeight(430, 114, -40), pictureHeight(430, 114, 100), pictureHeight(430, 114, 900)], [430, 330, 114]);
  assert.deepEqual([wordsUnder(64, 300), wordsUnder(64, 70), wordsUnder(64, 34)], [-24, -6, 30]);
  const [phone, open] = [frameLayout(SHAPES['Duo closed']), frameLayout(SHAPES['Duo open'])];
  const there = keepPlace(312 + 136, phone, open);
  assert.deepEqual([there, keepPlace(there, open, phone), keepPlace(0, open, phone)], [136, 312 + 136, 0]);
});

test('chat bubbles join one person on one day, with small corners on their side', () => {
  const list = [{ mine: true, day: 'a' }, { mine: true, day: 'a' }, { mine: false, day: 'a', by: 'Sam' }, { mine: false, day: 'a', by: 'Jo' }, { mine: false, day: 'b', by: 'Jo' }];
  assert.deepEqual(list.map((_, i) => bubbleRun(list, i)), [
    { first: true, last: false }, { first: false, last: true }, { first: true, last: true }, { first: true, last: true }, { first: true, last: true },
  ]);
  assert.deepEqual(bubbleCorners(true, true, false), [20, 20, 20, 20]);
  assert.deepEqual(bubbleCorners(true, false, true), [20, 6, 6, 20]);
  assert.deepEqual(bubbleCorners(false, true, true), [20, 20, 20, 6]);
});

test('ring, bars and wave', () => {
  const lit = (value: number, total: number) => ringTicks(value, total).filter(Boolean).length;
  assert.deepEqual([lit(1, 4), lit(0, 4), lit(4, 4), lit(0, 0), lit(9, 4)], [10, 0, 40, 0, 40]);
  assert.deepEqual([lit(1, 500), lit(499, 500)], [1, 39]);
  assert.deepEqual(barHeights([0, 2, 4]), [0, 50, 100]);
  assert.deepEqual(barHeights([0, 0]), [0, 0]);
  assert.ok(Math.max(...ASK_WAVE.map((w) => w.height)) <= 72);
});

test('a pull resists, moves one item or goes back, and a new wheel push is told from the glide', () => {
  assert.equal(pulled(0, 300, false), 0);
  assert.ok(pulled(40, 300, false) < 40);
  close(pulled(-5000, 300, false), -186);
  close(pulled(5000, 300, true), 30);
  assert.deepEqual([letGo(-55, 0, 300), letGo(55, 0, 300), letGo(-30, 0, 300), letGo(-45, 0, 900)], [1, -1, 0, 1]);
  assert.deepEqual([letGo(-25, -0.3, 300), letGo(-12, -2, 300), letGo(-90, 0.5, 300)], [1, 0, 0]);
  assert.deepEqual(pullLook(1000), { opacity: 0.65, scale: 0.96 });
  assert.deepEqual(pullNeedle(0), { move: 0, long: 3 });
  const path = [{ at: 0, raw: 0 }, { at: 60, raw: -30 }, { at: 120, raw: -44 }, { at: 140, raw: -45 }];
  close(pullSpeed(path, 145), -15 / 80);
  assert.deepEqual([pullSpeed(path, 400), pullSpeed([], 0)], [0, 0]);
  assert.deepEqual([newPush(8, 1, 9, 16), newPush(2, 1, 2, 40), newPush(-1, 1, 5, 16)], [false, false, false]);
  assert.deepEqual([newPush(24, 1, 5, 16), newPush(-10, 1, 20, 16), newPush(100, 1, 100, 200)], [true, true, true]);
});

test('pure.css has the same numbers as the look', () => {
  const css = readFileSync(new URL('pure.css', import.meta.url), 'utf8');
  const vars: Record<string, string> = lookVars();
  assert.equal(vars['--pure-radius-panel'], '22px');
  // The first value of each name is the default; later ones are for touch.
  const seen = new Map<string, string>();
  for (const [, name, value] of css.matchAll(/(--pure-[\w-]+):\s*([^;]+);/g)) if (!seen.has(name)) seen.set(name, value);
  const shared = [...seen].filter(([name]) => name in vars);
  assert.ok(shared.length > 15);
  for (const [name, value] of shared) assert.equal(value, vars[name], name);
});
