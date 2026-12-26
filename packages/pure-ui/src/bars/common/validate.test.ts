import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkTitle, graphemeLength, reportIssues, validateTabItems, validateToolbar } from './validate.ts';
import type { AppleBarItem, AppleToolbarConfig } from './types.ts';

const it = (o: Partial<AppleBarItem> & { id: string }): AppleBarItem => ({ title: o.id, symbol: 'star', ...o });
const grp = (id: string, items: AppleBarItem[]) => ({ id, items });
const codes = (c: AppleToolbarConfig, appName?: string) => validateToolbar(c, { appName }).map((i) => i.code);
const tab = (tabId: string, o: object = {}) => ({ tabId, title: tabId, symbol: 'sun.max.fill', ...o });

test('graphemes: ZWJ emoji and combining marks count as one', () => {
  assert.equal(graphemeLength('👨‍👩‍👧‍👦'), 1);
  assert.equal(graphemeLength('é'), 1);
  assert.equal(graphemeLength('abc'), 3);
});

test('title-too-long boundary 15 vs 16', () => {
  assert.deepEqual(checkTitle('a'.repeat(15), undefined, 'title'), []);
  assert.equal(checkTitle('a'.repeat(16), undefined, 'title')[0].code, 'title-too-long');
  assert.deepEqual(checkTitle('👨‍👩‍👧‍👦'.repeat(15), undefined, 't'), []);
  assert.equal(checkTitle('👨‍👩‍👧‍👦'.repeat(16), undefined, 't')[0].code, 'title-too-long');
  assert.deepEqual(checkTitle('é'.repeat(15), undefined, 't'), []);
  assert.equal(checkTitle('é'.repeat(16), undefined, 't')[0].code, 'title-too-long');
});

test('title-is-app-name is case/whitespace insensitive', () => {
  assert.equal(checkTitle('  Atlas ', 'atlas', 't')[0].code, 'title-is-app-name');
  assert.deepEqual(checkTitle('Today', 'Atlas', 't'), []);
  assert.deepEqual(checkTitle('Atlas', undefined, 't'), []);
});

test('missing-title fail/pass', () => {
  assert.ok(codes({ trailing: [grp('g', [it({ id: 'a', title: ' ' })])] }).includes('missing-title'));
  assert.ok(!codes({ trailing: [grp('g', [it({ id: 'a' })])] }).includes('missing-title'));
  assert.ok(validateTabItems([tab('a', { title: '' })]).some((i) => i.code === 'missing-title'));
});

test('missing-symbol fail/pass', () => {
  assert.ok(codes({ trailing: [grp('g', [it({ id: 'a', symbol: undefined })])] }).includes('missing-symbol'));
  assert.ok(!codes({ trailing: [grp('g', [it({ id: 'a', symbol: undefined, display: 'text' })])] }).includes('missing-symbol'));
  assert.ok(!codes({ trailing: [grp('g', [it({ id: 'a', symbol: undefined, systemItem: 'done' })])] }).includes('missing-symbol'));
});

test('tab-missing-icon fail/pass', () => {
  assert.ok(validateTabItems([tab('a', { symbol: undefined })]).some((i) => i.code === 'tab-missing-icon'));
  assert.equal(validateTabItems([tab('a', { symbol: undefined, iconSource: 'res://x' })]).length, 0);
});

test('duplicate-id across sections, menus and tabs', () => {
  assert.ok(codes({ leading: [grp('g1', [it({ id: 'x' })])], trailing: [grp('g2', [it({ id: 'x' })])] }).includes('duplicate-id'));
  assert.ok(codes({ trailing: [grp('g', [it({ id: 'a', menu: { items: [{ id: 'a', title: 'm' }] } })])] }).includes('duplicate-id'));
  assert.ok(codes({ trailing: [grp('g', [it({ id: 'a' })])], overflow: { items: [{ id: 'a', title: 'o' }] } }).includes('duplicate-id'));
  assert.ok(validateTabItems([tab('a'), tab('a')]).some((i) => i.code === 'duplicate-id'));
  assert.ok(!codes({ trailing: [grp('g', [it({ id: 'a' }), it({ id: 'b' })])] }).includes('duplicate-id'));
});

test('too-many-groups counts 3 as ok, 4 as error', () => {
  const g = (id: string) => grp(id, [it({ id: 'i' + id })]);
  assert.ok(!codes({ leading: [g('1')], center: [g('2')], trailing: [g('3')] }).includes('too-many-groups'));
  assert.ok(codes({ leading: [g('1'), g('4')], center: [g('2')], trailing: [g('3')] }).includes('too-many-groups'));
});

test('navigation does not count as a group', () => {
  const g = (id: string) => grp(id, [it({ id: 'i' + id })]);
  assert.ok(!codes({ navigation: 'back', leading: [g('1')], center: [g('2')], trailing: [g('3')] }).includes('too-many-groups'));
});

test('multiple-prominent and prominent-not-trailing', () => {
  const p = (id: string) => it({ id, prominent: true });
  assert.ok(codes({ trailing: [grp('g', [p('a'), p('b')])] }).includes('multiple-prominent'));
  assert.ok(!codes({ trailing: [grp('g', [p('a')])] }).includes('multiple-prominent'));
  assert.ok(codes({ leading: [grp('g', [p('a')])] }).includes('prominent-not-trailing'));
  assert.ok(!codes({ trailing: [grp('g', [p('a')])] }).includes('prominent-not-trailing'));
});

test('reserved-ellipsis', () => {
  for (const s of ['ellipsis', 'ellipsis.circle', 'ellipsis.circle.fill']) {
    assert.ok(codes({ trailing: [grp('g', [it({ id: 'a', symbol: s })])] }).includes('reserved-ellipsis'));
  }
  assert.ok(!codes({ trailing: [grp('g', [it({ id: 'a', symbol: 'star' })])] }).includes('reserved-ellipsis'));
});

test('text-navigation', () => {
  assert.ok(codes({ leading: [grp('g', [it({ id: 'a', title: 'Back', display: 'text' })])] }).includes('text-navigation'));
  assert.ok(codes({ leading: [grp('g', [it({ id: 'a', title: ' close ', display: 'text' })])] }).includes('text-navigation'));
  assert.ok(!codes({ leading: [grp('g', [it({ id: 'a', title: 'Back' })])] }).includes('text-navigation'));
  assert.ok(!codes({ leading: [grp('g', [it({ id: 'a', title: 'Edit', display: 'text' })])] }).includes('text-navigation'));
});

test('menu-too-deep', () => {
  const m2 = { id: 'm1', title: 'a', children: [{ id: 'm2', title: 'b' }] };
  const m3 = { id: 'm1', title: 'a', children: [{ id: 'm2', title: 'b', children: [{ id: 'm3', title: 'c' }] }] };
  assert.ok(!codes({ trailing: [grp('g', [it({ id: 'a', menu: { items: [m2] } })])] }).includes('menu-too-deep'));
  assert.ok(codes({ trailing: [grp('g', [it({ id: 'a', menu: { items: [m3] } })])] }).includes('menu-too-deep'));
});

test('empty-group and badge-low-priority', () => {
  assert.ok(codes({ trailing: [grp('g', [])] }).includes('empty-group'));
  assert.ok(codes({ trailing: [grp('g', [it({ id: 'a', hidden: true })])] }).includes('empty-group'));
  assert.ok(codes({ trailing: [grp('g', [it({ id: 'a', badge: 2, visibilityPriority: 'low' })])] }).includes('badge-low-priority'));
  assert.ok(!codes({ trailing: [grp('g', [it({ id: 'a', badge: 2 })])] }).includes('badge-low-priority'));
});

test('too-many-tabs by policy', () => {
  const six = ['a', 'b', 'c', 'd', 'e', 'f'].map((t) => tab(t));
  assert.equal(validateTabItems(six.slice(0, 5)).length, 0);
  assert.equal(validateTabItems(six)[0].level, 'warning');
  assert.equal(validateTabItems(six, { moreTabsPolicy: 'throw' })[0].level, 'error');
  assert.equal(validateTabItems(six, { moreTabsPolicy: 'system' }).length, 0);
});

test('reportIssues: warn once, throw collects errors, off is silent', () => {
  const issues = validateToolbar({ title: 'a'.repeat(16), trailing: [grp('g', [it({ id: 'a', prominent: true }), it({ id: 'b', prominent: true }), it({ id: 'c', title: '' })])] });
  const logs: string[] = [];
  const seen = new Set<string>();
  reportIssues(issues, 'warn', seen, (m) => logs.push(m));
  const n = logs.length;
  assert.ok(n >= 3);
  reportIssues(issues, 'warn', seen, (m) => logs.push(m));
  assert.equal(logs.length, n);
  assert.throws(() => reportIssues(issues, 'throw', new Set(), () => {}), /missing-title[\s\S]*multiple-prominent/);
  const l2: string[] = [];
  reportIssues(issues, 'off', new Set(), (m) => l2.push(m));
  assert.equal(l2.length, 0);
});
