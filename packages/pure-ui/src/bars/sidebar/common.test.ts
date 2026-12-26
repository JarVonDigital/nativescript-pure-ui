import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markedRow, rowToOpen } from './common.ts';

const rows = [{ id: 'home', title: 'Home' }, { id: 'clients', title: 'Clients', children: [{ id: 'leads', title: 'Leads' }, { id: 'plans', title: 'Plans' }] }];

test('the open row is marked, or the closed row it is under', () => {
  assert.equal(markedRow(rows, 'home', new Set()), 'home');
  assert.equal(markedRow(rows, 'plans', new Set()), 'plans');
  assert.equal(markedRow(rows, 'plans', new Set(['clients'])), 'clients');
  assert.equal(markedRow(rows, 'settings', new Set()), '');
});

test('a row with rows under it opens the first, unless one is open', () => {
  assert.equal(rowToOpen(rows, 'home', 'leads'), 'home');
  assert.equal(rowToOpen(rows, 'clients', 'home'), 'leads');
  assert.equal(rowToOpen(rows, 'clients', 'plans'), '');
  assert.equal(rowToOpen(rows, 'plans', 'leads'), 'plans');
});
