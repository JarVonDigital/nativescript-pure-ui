import assert from 'node:assert';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { APPLE_NAMES, SMALL } from './apple-names.ts';
import { drawingOf, ICONS, registerIcons } from './icons.ts';

const root = new URL('../../', import.meta.url).pathname;
const code = (pattern: string): string => globSync(pattern, { cwd: root }).filter((f) => !/\.(test|d)\.ts$/.test(f)).map((f) => readFileSync(root + f, 'utf8')).join('\n');

test('every Apple name shows a drawing that is in the set', () => {
  for (const [apple, name] of Object.entries(APPLE_NAMES)) assert.ok(name in ICONS, `${apple}: ${name}`);
  for (const name of SMALL) assert.ok(name in ICONS, name);
});

test('every icon the native parts ask for has a drawing', () => {
  const asked = [...code('src/{kit,components}/**/*.ts').matchAll(/sys:\/\/([a-z0-9.]+)/g)].map((m) => m[1]);
  assert.ok(asked.length > 10);
  assert.deepEqual(asked.filter((name) => !(APPLE_NAMES[name] in ICONS)), []);
});

test('every icon the web parts ask for has a drawing', () => {
  const asked = [...code('web/*.ts').matchAll(/<pure-icon [^>]*?\[?name\]?="([^"]+)"/g)].flatMap(([, v]) => (/^[a-z0-9-]+$/.test(v) ? [v] : [...v.replace(/=== '[^']+'/g, '').matchAll(/'([^']+)'/g)].map((m) => m[1])));
  assert.ok(asked.length > 10);
  assert.deepEqual(asked.filter((name) => !(name in ICONS)), []);
});

test('every drawing is one the apps can draw: absolute M, L, C and Z with the right number of values', () => {
  const values = { M: 2, L: 2, C: 6, Z: 0 };
  for (const name of Object.keys(ICONS)) {
    const { fill, line } = drawingOf(name)!;
    for (const d of [...fill, line]) for (const [, op, rest] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
      assert.equal(rest.trim().split(/\s+/).filter((v) => v && !isNaN(+v)).length, values[op as 'M'], `${name}: ${op}${rest}`);
    }
  }
});

test('an app can add its own', () => {
  registerIcons({ mine: 'M1 1L2 2' });
  assert.deepEqual(drawingOf('mine'), { fill: [], line: 'M1 1L2 2' });
});
