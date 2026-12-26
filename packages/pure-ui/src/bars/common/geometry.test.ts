import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barSlotAt, barSlotLabelFrame, computeFloatingFrame, hiddenBarRow, verticalBarFrame, type FloatInput } from './geometry.ts';

const win = { x: 0, y: 0, width: 400, height: 800 };
const safe = { top: 50, left: 0, bottom: 34, right: 0 };
const base: FloatInput = {
  window: win, content: { x: 0, y: 0, width: 400, height: 700 }, safe, edge: 'none',
  size: { width: 100, height: 44 }, anchor: 'center', rtl: false, gap: 12, stackIndex: 0,
};

test('horizontal bar, centre anchor', () => {
  const f = computeFloatingFrame(base);
  assert.equal(f.x, 150);
  assert.equal(f.y, 700 - 12 - 44);
});

test('horizontal bar, trailing anchor LTR and RTL', () => {
  assert.equal(computeFloatingFrame({ ...base, anchor: 'trailing' }).x, 400 - 24 - 100);
  assert.equal(computeFloatingFrame({ ...base, anchor: 'trailing', rtl: true }).x, 24);
});

test('stackIndex stacks away from the bar', () => {
  const a = computeFloatingFrame(base);
  const b = computeFloatingFrame({ ...base, stackIndex: 1 });
  assert.equal(a.y - b.y, 44 + 12);
});

test('window-relative offset follows the current window width', () => {
  const narrow = computeFloatingFrame({ ...base, horizontalOffsetRatio: -0.1 });
  const wide = computeFloatingFrame({ ...base, window: { ...win, width: 800 }, content: { ...base.content, width: 800 }, horizontalOffsetRatio: -0.1 });
  assert.equal(narrow.x, 110);
  assert.equal(wide.x, 270);
});

test('vertical bar leading edge: control docks at content leading side', () => {
  const f = computeFloatingFrame({ ...base, edge: 'leading', content: { x: 80, y: 0, width: 320, height: 800 }, safe: { top: 0, left: 0, bottom: 0, right: 0 } });
  assert.equal(f.x, 92);
});

test('vertical bar trailing edge: control docks at content trailing side', () => {
  const f = computeFloatingFrame({ ...base, edge: 'trailing', content: { x: 0, y: 0, width: 320, height: 800 }, safe: { top: 0, left: 0, bottom: 0, right: 0 } });
  assert.equal(f.x, 320 - 12 - 100);
});

test('vertical detected by narrower content when edge unknown', () => {
  const f = computeFloatingFrame({ ...base, content: { x: 0, y: 0, width: 320, height: 800 }, safe: { top: 0, left: 0, bottom: 0, right: 0 } });
  assert.equal(f.x, 320 - 12 - 100);
});

test('asymmetric safe areas clamp left and right separately', () => {
  const l = computeFloatingFrame({ ...base, anchor: 'trailing', rtl: true, content: { x: 0, y: 0, width: 400, height: 700 }, safe: { top: 0, left: 60, bottom: 34, right: 0 } });
  assert.equal(l.x, 84);
  const r = computeFloatingFrame({ ...base, anchor: 'trailing', safe: { top: 0, left: 0, bottom: 34, right: 60 } });
  assert.equal(r.x, 400 - 60 - 24 - 100);
});

test('bottom safe area clamps y', () => {
  const f = computeFloatingFrame({ ...base, content: { x: 0, y: 0, width: 400, height: 800 }, safe: { top: 0, left: 0, bottom: 34, right: 0 } });
  assert.equal(f.y, 800 - 34 - 24 - 44);
});

test('tiny window clamps without NaN', () => {
  const f = computeFloatingFrame({ ...base, window: { x: 0, y: 0, width: 90, height: 60 }, content: { x: 0, y: 0, width: 90, height: 60 }, safe: { top: 0, left: 0, bottom: 0, right: 0 } });
  assert.ok(Number.isFinite(f.x) && Number.isFinite(f.y));
  assert.equal(f.x, 24);
  assert.equal(f.y, 24);
});

test('stackIndex clamps at top safe area', () => {
  const f = computeFloatingFrame({ ...base, stackIndex: 50 });
  assert.equal(f.y, 50 + 24);
});

test('bar capsule given: centre, trailing LTR/RTL align to the capsule and share one gap', () => {
  const bar = { x: 100, y: 700, width: 200, height: 62 };
  const centre = computeFloatingFrame({ ...base, bar, barGap: 16 });
  assert.equal(centre.x, 200 - 50);
  assert.equal(centre.y, 700 - 16 - 44);
  const trailing = computeFloatingFrame({ ...base, bar, barGap: 16, anchor: 'trailing' });
  assert.equal(trailing.x + trailing.width, 300);
  assert.equal(trailing.y, centre.y);
  const rtl = computeFloatingFrame({ ...base, bar, barGap: 16, anchor: 'trailing', rtl: true });
  assert.equal(rtl.x, 100);
});

test('bar capsule given: edge-hugging capsule is clamped to the safe area only', () => {
  const bar = { x: 0, y: 700, width: 400, height: 62 };
  const f = computeFloatingFrame({ ...base, bar, anchor: 'trailing', safe: { top: 0, left: 0, bottom: 34, right: 20 } });
  assert.equal(f.x, 400 - 20 - 8 - 100);
});

test('bar capsule is ignored for vertical bars', () => {
  const f = computeFloatingFrame({ ...base, edge: 'trailing', bar: { x: 0, y: 700, width: 200, height: 62 }, content: { x: 0, y: 0, width: 320, height: 800 }, safe: { top: 0, left: 0, bottom: 0, right: 0 } });
  assert.equal(f.x, 320 - 12 - 100);
});

test('region: centred pill centres in region, y from content bottom', () => {
  const f = computeFloatingFrame({ ...base, region: { x: 100, width: 200 } });
  assert.equal(f.x, 150);
  assert.equal(f.y, 700 - 24 - 44);
});

test('region: trailing pill sits at region trailing edge minus gap, ignoring offsets', () => {
  const f = computeFloatingFrame({ ...base, anchor: 'trailing', region: { x: 100, width: 200 }, horizontalOffsetRatio: -0.5, content: { x: 0, y: 0, width: 300, height: 700 } });
  assert.equal(f.x, 300 - 24 - 100);
});

test('region: RTL trailing uses region leading edge plus gap', () => {
  const f = computeFloatingFrame({ ...base, anchor: 'trailing', rtl: true, region: { x: 100, width: 200 } });
  assert.equal(f.x, 124);
});

test('hidden vertical bar: the last control sits in its column at its bottom end, the rest beside it on the same row', () => {
  const cap = { x: 350, y: 400, width: 48, height: 250 };
  const [timer, exit] = hiddenBarRow(win, safe, cap, [160, 44], 44, 12);
  assert.equal(exit.x + exit.width / 2, cap.x + cap.width / 2);
  assert.equal(exit.y + exit.height, cap.y + cap.height);
  assert.equal(timer.y, exit.y);
  assert.equal(timer.x + timer.width, cap.x - 12);
});

test('hidden horizontal bar: controls stay on its row, ending at the trailing margin', () => {
  const cap = { x: 24, y: 720, width: 230, height: 60 };
  const [exit] = hiddenBarRow(win, safe, cap, [44], 44, 12);
  assert.equal(exit.y + 22, 750);
  assert.equal(exit.x + exit.width, 400 - 24);
});

test('vertical bar slot matches the iPhone Duo outer display', () => {
  const f = verticalBarFrame({ x: 0, y: 0, width: 466, height: 678 }, { top: 0, left: 0, bottom: 34, right: 84 });
  assert.deepEqual(f, { x: 394, y: 608, width: 48, height: 48 });
});

test('bar slot under the finger and its name label', () => {
  const row = { x: 20, y: 720, width: 360, height: 60 };
  assert.equal(barSlotAt(row, { x: 21, y: 740 }, 5, false), 0);
  assert.equal(barSlotAt(row, { x: 200, y: 740 }, 5, false), 2);
  assert.equal(barSlotAt(row, { x: 999, y: 740 }, 5, false), 4);
  assert.equal(barSlotAt(row, { x: 21, y: 740 }, 5, true), 4);
  const size = { width: 100, height: 32 };
  assert.deepEqual(barSlotLabelFrame(win, row, 2, 5, size, false), { x: 150, y: 676, ...size });
  assert.equal(barSlotLabelFrame(win, row, 0, 5, size, false).x, 8); // kept on screen
  const rail = { x: 330, y: 300, width: 50, height: 250 };
  assert.equal(barSlotAt(rail, { x: 350, y: 420 }, 5, false), 2);
  assert.deepEqual(barSlotLabelFrame(win, rail, 2, 5, size, false), { x: 218, y: 409, ...size });
});
