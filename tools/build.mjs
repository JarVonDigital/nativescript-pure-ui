// Builds dist/pure-ui, the package other apps install: `npm run build`.
// Angular's partial mode, one file per source file so NativeScript can pick .ios and .android.
// Apps convert @NativeClass in their own source only, so a package ships those classes as ES5 already.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import ts from 'typescript';

const MARK = '/*__NativeClass__*/';
const from = 'packages/pure-ui', work = 'dist/work', out = 'dist/pure-ui';

/** The marked classes of one JavaScript file as ES5, which is what the iOS runtime can extend. */
function lowerNativeClasses(code) {
  const file = ts.createSourceFile('x.js', code, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS);
  const edits = [];
  const visit = (node) => {
    if (ts.isClassDeclaration(node)) {
      const at = code.lastIndexOf(MARK, node.getStart());
      if (at >= node.getFullStart()) {
        const text = code.slice(node.getStart(), node.end).replace(/^export /, '');
        const js = ts.transpileModule(text, {
          compilerOptions: {
            target: ts.ScriptTarget.ES5, module: ts.ModuleKind.ESNext, ignoreDeprecations: '6.0',
            noEmitHelpers: true, useDefineForClassFields: false,
          },
        }).outputText.replace(/^\s*(['"])use strict\1;?/, '');
        const exported = code.slice(node.getStart(), node.end).startsWith('export ') ? `export { ${node.name.text} };\n` : '';
        edits.push([at, node.end, js + exported]);
        return;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  for (const [start, end, js] of edits.reverse()) code = code.slice(0, start) + js + code.slice(end);
  return { code, count: edits.length };
}

rmSync('dist/work', { recursive: true, force: true });
rmSync(out, { recursive: true, force: true });
cpSync(from, work, { recursive: true, filter: (f) => !f.endsWith('.test.ts') });

let marked = 0;
for (const f of globSync(`${work}/src/**/*.ts`)) {
  const text = readFileSync(f, 'utf8');
  if (!text.includes('@NativeClass')) continue;
  writeFileSync(f, text.replace(/^([ \t]*)@NativeClass(\(\))?/gm, (_, pad) => (marked++, pad + MARK)));
}

const shared = {
  strict: true, target: 'ES2022', module: 'ESNext', moduleResolution: 'bundler', experimentalDecorators: true,
  useDefineForClassFields: false, skipLibCheck: true, declaration: true, rewriteRelativeImportExtensions: true,
};
const angularCompilerOptions = { compilationMode: 'partial', strictTemplates: true };
const project = (name, options, files) => {
  writeFileSync(`${work}/${name}`, JSON.stringify({ compilerOptions: { ...shared, ...options }, angularCompilerOptions, files }));
  execFileSync('npx', ['ngc', '-p', `${work}/${name}`], { stdio: 'inherit' });
};
const platformFiles = globSync(`${work}/src/**/*.{ios,android}.ts`).map((f) => './' + relative(work, f));
// strict is off as in a NativeScript app: Apple's typings do not hold under it.
writeFileSync(`${work}/references.d.ts`, `/// <reference path="${join(process.cwd(), 'node_modules/@nativescript/types/index.d.ts')}" />\n`);
project('native.json', { strict: false, lib: ['ESNext', 'DOM'], types: [], rootDir: '.', outDir: '../pure-ui' },
  ['references.d.ts', 'src/index.ts', 'src/bars/ios/uikit-27.d.ts', ...platformFiles]);
project('web.json', { lib: ['ES2022', 'DOM', 'DOM.Iterable'], types: [], rootDir: '.', outDir: '../pure-ui' }, ['web/index.ts']);

let lowered = 0;
for (const f of globSync(`${out}/src/**/*.js`)) {
  const { code, count } = lowerNativeClasses(readFileSync(f, 'utf8'));
  if (count) writeFileSync(f, code);
  lowered += count;
}
if (lowered !== marked) throw new Error(`${marked} native classes in the source, ${lowered} converted`);

// What the compiler does not write: styles, and the typings written by hand.
for (const f of globSync([`${work}/src/**/*.{css,d.ts}`, `${work}/web/pure.css`, `${work}/{README,BARS}.md`, `${work}/LICENSE`])) {
  const to = join(out, relative(work, f));
  mkdirSync(dirname(to), { recursive: true });
  cpSync(f, to);
}
const pkg = JSON.parse(readFileSync(`${from}/package.json`, 'utf8'));
delete pkg.private;
Object.assign(pkg, {
  main: 'src/index.js', types: 'src/index.d.ts',
  exports: {
    '.': { types: './src/index.d.ts', default: './src/index.js' },
    './web': { types: './web/index.d.ts', default: './web/index.js' },
    './web/pure.css': './web/pure.css',
    './src/ui.css': './src/ui.css',
    './package.json': './package.json',
  },
});
for (const e of ['src/index.js', 'src/index.d.ts', 'web/index.js', 'web/index.d.ts', 'src/ui.css'])
  if (!existsSync(join(out, e))) throw new Error(`missing ${e}`);
writeFileSync(join(out, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');
rmSync(work, { recursive: true });
console.log(`dist/pure-ui: ${lowered} native classes converted`);
