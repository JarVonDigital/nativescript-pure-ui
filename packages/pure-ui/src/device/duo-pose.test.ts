import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLUMN_INSET, DUO_SMALL_CORNER, ORIENTATION, SMALL_CORNER, cornerRadii, dockRadii, duoPose, isColumnDisplay, sheetRadii } from './duo-pose.ts';

test('big edge follows the orientation', () => {
  assert.equal(duoPose(ORIENTATION.portrait).bigEdge, 'right');
  assert.equal(duoPose(ORIENTATION.landscapeRight).bigEdge, 'bottom');
  assert.equal(duoPose(ORIENTATION.landscapeLeft).bigEdge, 'top');
  assert.equal(duoPose(ORIENTATION.portraitUpsideDown).bigEdge, 'left');
  assert.equal(duoPose(0).bigEdge, 'right');
});

test('the dock keeps out of the camera corner', () => {
  assert.equal(duoPose(ORIENTATION.portrait).dockSide, 'right');
  assert.equal(duoPose(ORIENTATION.landscapeLeft).dockSide, 'right');
  assert.equal(duoPose(ORIENTATION.landscapeRight).dockSide, 'left');
  assert.equal(duoPose(ORIENTATION.portraitUpsideDown).dockSide, 'right');
});

test('screen corners: the two on the big edge are big, the others square', () => {
  assert.deepEqual(cornerRadii('right', 59), { topLeft: 0, topRight: 59, bottomRight: 59, bottomLeft: 0 });
  assert.deepEqual(cornerRadii('bottom', 59), { topLeft: 0, topRight: 0, bottomRight: 59, bottomLeft: 59 });
  assert.deepEqual(cornerRadii('top', 59), { topLeft: 59, topRight: 59, bottomRight: 0, bottomLeft: 0 });
  assert.deepEqual(cornerRadii('left', 59), { topLeft: 59, topRight: 0, bottomRight: 0, bottomLeft: 59 });
  assert.equal(DUO_SMALL_CORNER, 0);
});

test('a symmetric display gets one radius on every corner', () => {
  assert.deepEqual(cornerRadii(null, 47), { topLeft: 47, topRight: 47, bottomRight: 47, bottomLeft: 47 });
});

test('dock: only the outer bottom corner follows the display, the rest keep the card radius', () => {
  // portrait: right edge is big, dock bottom-right
  assert.deepEqual(dockRadii('right', 'right', 59), { topLeft: SMALL_CORNER, topRight: SMALL_CORNER, bottomLeft: SMALL_CORNER, bottomRight: 59 });
  // landscape left: top is big, so the bottom-right display corner is square
  assert.deepEqual(dockRadii('top', 'right', 59), { topLeft: SMALL_CORNER, topRight: SMALL_CORNER, bottomLeft: SMALL_CORNER, bottomRight: 0 });
  // landscape right: bottom is big, dock bottom-left
  assert.equal(dockRadii('bottom', 'left', 59).bottomLeft, 59);
  assert.equal(dockRadii('bottom', 'left', 59).bottomRight, SMALL_CORNER);
});

test('column display detection', () => {
  assert.equal(isColumnDisplay({ left: 0, right: 84 }), true);
  assert.equal(isColumnDisplay({ left: 84, right: 0 }), true);
  assert.equal(isColumnDisplay({ left: 62, right: 62 }), false);
  assert.equal(isColumnDisplay({ left: 0, right: 0 }), false);
  assert.equal(isColumnDisplay({ left: 0, right: COLUMN_INSET - 1 }), false);
});

test('sheet: top corners are the sheet\'s, bottom corners follow the display', () => {
  assert.deepEqual(sheetRadii('right', 59), { topLeft: SMALL_CORNER, topRight: SMALL_CORNER, bottomLeft: 0, bottomRight: 59 });
  assert.deepEqual(sheetRadii('top', 59), { topLeft: SMALL_CORNER, topRight: SMALL_CORNER, bottomLeft: 0, bottomRight: 0 });
  assert.deepEqual(sheetRadii('bottom', 59), { topLeft: SMALL_CORNER, topRight: SMALL_CORNER, bottomLeft: 59, bottomRight: 59 });
  assert.deepEqual(sheetRadii('left', 59), { topLeft: SMALL_CORNER, topRight: SMALL_CORNER, bottomLeft: 59, bottomRight: 0 });
  assert.deepEqual(sheetRadii(null, 47), { topLeft: SMALL_CORNER, topRight: SMALL_CORNER, bottomLeft: 47, bottomRight: 47 });
});
