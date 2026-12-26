import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitColumns, nextSort, parseSort, sortRows, writeSort } from './table-logic.ts';

const columns = [{ key: 'name', title: 'Name', min: 120 }, { key: 'note', title: 'Note', min: 100, drop: 2 }, { key: 'due', title: 'Due', width: 80, drop: 1 }];

test('columns drop from the least important side and share the rest', () => {
  assert.deepEqual(fitColumns(columns, 500).map((c) => c.width), [220, 200, 80]);
  assert.deepEqual(fitColumns(columns, 250).map((c) => c.column.key), ['name', 'due']);
  assert.deepEqual(fitColumns(columns, 50).map((c) => c.column.key), ['name']);
});

test('sorting by number or text, with empty values last both ways', () => {
  const rows = [{ id: 'a', cells: { n: 'b' }, order: { c: 200 } }, { id: 'b', cells: { n: '' }, order: { c: 30 } }, { id: 'c', cells: { n: 'A' }, order: { c: 4 } }];
  const ids = (key: string, down: boolean) => sortRows(rows, { key, down }).map((r) => r.id).join('');
  assert.equal(ids('c', false), 'cba');
  assert.equal(ids('n', false), 'cab');
  assert.equal(ids('n', true), 'acb');
});

test('header clicks go up, down, then back, and are remembered as text', () => {
  const up = nextSort(null, 'due'), down = nextSort(up, 'due');
  assert.deepEqual([up, down, nextSort(down, 'due')], [{ key: 'due', down: false }, { key: 'due', down: true }, null]);
  assert.deepEqual(parseSort(writeSort(down)), down);
  assert.equal(parseSort(''), null);
});
