import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expectedVerticalOrder, normalizeTrailing, planGroupSegments, predictOverflowOrder, resolvePriority } from './plan.ts';
import type { AppleBarGroup, AppleBarItem } from './types.ts';

const it = (id: string, o: Partial<AppleBarItem> = {}): AppleBarItem => ({ id, title: id, symbol: 's', ...o });
const g = (id: string, items: AppleBarItem[], o: Partial<AppleBarGroup> = {}): AppleBarGroup => ({ id, items, ...o });

test('resolvePriority precedence: item > badge > group > standard', () => {
  assert.equal(resolvePriority(g('g', [], { visibilityPriority: 'low' }), it('a', { visibilityPriority: 'high', badge: 1 })), 'high');
  assert.equal(resolvePriority(g('g', [], { visibilityPriority: 'low' }), it('a', { visibilityPriority: 'low', badge: 1 })), 'low');
  assert.equal(resolvePriority(g('g', [], { visibilityPriority: 'low' }), it('a', { badge: 'indicator' })), 'high');
  assert.equal(resolvePriority(g('g', [], { visibilityPriority: 'low' }), it('a')), 'low');
  assert.equal(resolvePriority(g('g', []), it('a')), 'standard');
  assert.equal(resolvePriority(g('g', []), it('a', { badge: '' })), 'standard');
});

test('planGroupSegments [sym, sym, text, sym]', () => {
  const segs = planGroupSegments(g('g', [it('a'), it('b'), it('c', { display: 'text' }), it('d')]));
  assert.deepEqual(segs.map((s) => [s.kind, s.items.map((i) => i.id)]), [['symbol', ['a', 'b']], ['text', ['c']], ['symbol', ['d']]]);
});

test('planGroupSegments: systemItem with text display counts as symbol; hidden stays', () => {
  const segs = planGroupSegments(g('g', [it('a', { display: 'text', systemItem: 'edit' }), it('b', { hidden: true })]));
  assert.equal(segs.length, 1);
  assert.equal(segs[0].items.length, 2);
});

test('normalizeTrailing moves prominent to end of last group without mutating', () => {
  const input = [g('g1', [it('p', { prominent: true }), it('a')]), g('g2', [it('b')])];
  const snapshot = JSON.stringify(input);
  const out = normalizeTrailing(input);
  assert.equal(JSON.stringify(input), snapshot);
  assert.deepEqual(out[0].items.map((i) => i.id), ['a']);
  assert.deepEqual(out[1].items.map((i) => i.id), ['b', 'p']);
});

test('normalizeTrailing is a no-op without prominent', () => {
  const input = [g('g1', [it('a')])];
  assert.deepEqual(normalizeTrailing(input), input);
  assert.notEqual(normalizeTrailing(input), input);
  assert.deepEqual(normalizeTrailing([]), []);
});

test('expectedVerticalOrder: nav, prominent, leading, center, trailing; hidden excluded', () => {
  const order = expectedVerticalOrder({
    navigation: 'back',
    leading: [g('l', [it('l1')])],
    center: [g('c', [it('c1'), it('c2', { hidden: true })])],
    trailing: [g('t', [it('t1'), it('p', { prominent: true }), it('t2')])],
  });
  assert.deepEqual(order, ['__nav_back', 'p', 'l1', 'c1', 't1', 't2']);
  assert.deepEqual(expectedVerticalOrder({ navigation: 'close' }), ['__nav_close']);
  assert.deepEqual(expectedVerticalOrder({}), []);
});

test('predictOverflowOrder: low first, then lowest in vertical order; never nav/prominent', () => {
  const cfg = {
    navigation: 'back' as const,
    leading: [g('l', [it('l1')])],
    trailing: [g('t', [it('t1', { visibilityPriority: 'low' }), it('t2'), it('t3', { badge: 3 }), it('p', { prominent: true })])],
  };
  const o = predictOverflowOrder(cfg);
  assert.ok(!o.includes('__nav_back') && !o.includes('p'));
  assert.deepEqual(o, ['t1', 't2', 'l1', 't3']);
});

test('predictOverflowOrder group priority applies', () => {
  const o = predictOverflowOrder({ leading: [g('l', [it('a')], { visibilityPriority: 'high' })], trailing: [g('t', [it('b')], { visibilityPriority: 'low' })] });
  assert.deepEqual(o, ['b', 'a']);
});
