import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import YAML from 'yaml';
import assert from 'node:assert/strict';
import { FIX_MAX_CHANGES, KINDS, classifyFix, classifyPR, isSafeHref, validateDemo, validateMarkdown, validateMeta } from '../scripts/lib/rules.mjs';

const add = (filename) => ({ filename, status: 'added' });

test('a new entry is content lane', () => {
  const r = classifyPR([add('entries/dropout/meta.yml'), add('entries/dropout/index.md'), add('entries/dropout/demo.js')]);
  assert.deepEqual(r, { lane: 'content', slug: 'dropout' });
});

test('adding a demo, translation or image to an existing entry is content lane', () => {
  assert.equal(classifyPR([add('entries/perceptron/demo.js')]).lane, 'content');
  assert.equal(classifyPR([add('entries/perceptron/index.fr.md')]).lane, 'content');
  assert.equal(classifyPR([add('entries/perceptron/figure-1.png')]).lane, 'content');
});

test('anything else is engine lane', () => {
  const engine = (files) => assert.equal(classifyPR(files).lane, 'engine', JSON.stringify(files));
  engine([]);
  engine([{ filename: 'entries/perceptron/index.md', status: 'modified' }]);
  engine([{ filename: 'entries/perceptron/demo.js', status: 'removed' }]);
  engine([{ filename: 'entries/perceptron/demo.js', status: 'renamed' }]);
  engine([add('entries/a/index.md'), add('entries/b/index.md')]);
  engine([add('.github/workflows/ci.yml')]);
  engine([add('scripts/lib/rules.mjs')]);
  engine([add('package.json')]);
  engine([add('wanted.yml')]);
  engine([add('entries/dropout/index.md'), add('README.md')]);
  engine([add('entries/_template/index.md')]);
  engine([add('entries/Dropout/index.md')]);
  engine([add('entries/dropout/sub/index.md')]);
  engine([add('entries/dropout/evil.svg')]);
  engine([add('entries/dropout/index.html')]);
  engine([add('entries/dropout/index.xx.md')]);
  engine([add('entries/../.github/workflows/x.yml')]);
  engine([add('entries/dropout')]);
});

test('links', () => {
  for (const ok of ['https://arxiv.org/abs/1706.03762', 'entry:transformer', '#how-it-works']) assert.ok(isSafeHref(ok), ok);
  for (const bad of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'http://example.com', 'data:text/html,x', '//evil.example', '../../x', 'vbscript:x', 'https://a b'])
    assert.ok(!isSafeHref(bad), bad);
});

test('markdown checks', () => {
  const long = 'x'.repeat(250);
  assert.deepEqual(validateMarkdown(`${long}\n\n[a](entry:b) [c](https://d.example)`, { fileName: 'i.md' }), []);
  assert.ok(validateMarkdown(`${long} <script>alert(1)</script>`, { fileName: 'i.md' }).length);
  assert.ok(validateMarkdown(`${long} <img src=x onerror=alert(1)>`, { fileName: 'i.md' }).length);
  assert.ok(validateMarkdown(`${long} [x](javascript:alert(1))`, { fileName: 'i.md' }).length);
  assert.ok(validateMarkdown(`${long} ![x](https://evil.example/t.png)`, { fileName: 'i.md' }).length);
  assert.ok(validateMarkdown(`# Title\n${long}`, { fileName: 'i.md' }).length);
  assert.ok(validateMarkdown('too short', { fileName: 'i.md' }).length);
  // HTML inside code is fine.
  assert.deepEqual(validateMarkdown(`${long}\n\n\`<b>\`\n\n\`\`\`\n<div>\n\`\`\``, { fileName: 'i.md' }), []);
});

test('meta checks', () => {
  assert.deepEqual(validateMeta({ title: 'Dropout', summary: 'Randomly switch off neurons.' }), []);
  assert.ok(validateMeta({ title: 'Dropout' }).length);
  assert.ok(validateMeta({ title: 'Dropout', summary: 'Randomly switch off neurons.', script: 'x' }).length);
  assert.ok(validateMeta({ title: 'Dropout', summary: 'Randomly switch off neurons.', sources: [{ title: 'x', url: 'javascript:alert(1)' }] }).length);
  assert.ok(validateMeta({ title: 'Dropout', summary: 'Randomly switch off neurons.', related: ['Not A Slug'] }).length);
  assert.ok(validateMeta(['a']).length);
  assert.ok(validateMeta(null).length);
});

test('demo checks', () => {
  assert.deepEqual(validateDemo('const c = 1;'), []);
  assert.ok(validateDemo('const s = "</script><script>alert(1)</script>";').length);
  assert.ok(validateDemo('const s = "</SCRIPT >";').length);
  assert.ok(validateDemo('// <!-- x').length);
  assert.ok(validateDemo('   ').length);
});

test('file names in reasons are inert', () => {
  const r = classifyPR([{ filename: 'docs/`@everyone`<img src=x>\nhi.md', status: 'added' }]);
  assert.equal(r.lane, 'engine');
  for (const reason of r.reasons) assert.ok(!/[<>\n]/.test(reason.replace('entries/<slug>/', '')), reason);
  assert.ok(r.reasons[0].includes('`entries/<slug>/`'));
});

test('hook: one bold subject, plain text, sensible length', () => {
  const base = { title: 'Softmax', summary: 'A function that turns scores into probabilities.' };
  const ok = (hook) => assert.deepEqual(validateMeta({ ...base, hook }), [], hook);
  const bad = (hook) => assert.equal(validateMeta({ ...base, hook }).length, 1, String(hook));
  ok('raising the temperature of a **softmax** makes output more varied');
  bad('raising the temperature of a softmax makes output more varied'); // no bold subject
  bad('**softmax** and **temperature** are both bold here, which is two');
  bad('a **softmax** hook with <script> in it, which is not allowed');
  bad('a **softmax** hook with a [link](https://example.org) in it');
  bad('**short**');
  bad(42);
});

test('kind and infobox', () => {
  const base = { title: 'Collatz conjecture', summary: 'Halve it if even, triple and add one if odd.' };
  const errs = (extra) => validateMeta({ ...base, ...extra });
  assert.deepEqual(errs({ kind: 'problem', infobox: { posed_by: 'Lothar Collatz', year: 1937, status: 'open' } }), []);
  assert.deepEqual(errs({ kind: 'concept' }), []);
  assert.deepEqual(errs({ kind: 'problem', infobox: { year: 'around 1801' } }), []);
  assert.equal(errs({ kind: 'recipe' }).length, 1);
  assert.equal(errs({ infobox: { year: 1937 } }).length, 1); // infobox without kind
  assert.equal(errs({ kind: 'problem', infobox: { inventor: 'x' } }).length, 1); // not a problem field
  assert.equal(errs({ kind: 'problem', infobox: { status: 'probably true' } }).length, 1);
  assert.equal(errs({ kind: 'concept', infobox: { field: '<b>AI</b>' } }).length, 1);
  assert.equal(errs({ kind: 'concept', infobox: { field: '' } }).length, 1);
  assert.equal(errs({ kind: 'concept', infobox: ['field'] }).length, 1);
  assert.equal(errs({ kind: 'concept', infobox: { year: 3000 } }).length, 1);
});

test('every kind has a template whose meta.yml is valid and uses that kind', () => {
  const dir = new URL('../entries/_templates/', import.meta.url);
  const kinds = readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  assert.deepEqual(kinds, Object.keys(KINDS).sort());
  for (const k of kinds) {
    const meta = YAML.parse(readFileSync(new URL(`${k}/meta.yml`, dir), 'utf8'));
    assert.equal(meta.kind, k);
    assert.deepEqual(validateMeta(meta), [], k);
    assert.deepEqual(Object.keys(meta.infobox), Object.keys(KINDS[k].fields), `${k} template lists every field in order`);
    assert.deepEqual(validateMarkdown(readFileSync(new URL(`${k}/index.md`, dir), 'utf8'), { fileName: `${k}/index.md` }), [], k);
  }
});

import { describeDuplicate, findDuplicates } from '../scripts/lib/duplicates.mjs';

test('copied demos, articles and untranslated translations are caught', () => {
  const demo = readFileSync(new URL('../entries/gradient-descent/demo.js', import.meta.url), 'utf8');
  const body = readFileSync(new URL('../entries/softmax/index.md', import.meta.url), 'utf8');
  const other = readFileSync(new URL('../entries/k-means/index.md', import.meta.url), 'utf8');
  const otherDemo = readFileSync(new URL('../entries/perceptron/demo.js', import.meta.url), 'utf8');
  const base = [
    { slug: 'gradient-descent', demo, body: other.replace(/k/g, 'q'), translations: {} },
    { slug: 'softmax', body, translations: {} },
    { slug: 'perceptron', demo: otherDemo, body: 'An unrelated text about perceptrons and lines. '.repeat(20), translations: {} },
  ];
  assert.deepEqual(findDuplicates(base), [], 'distinct entries are not duplicates');

  // An exact copy, and a disguised one (renamed variables, comments removed).
  const disguised = demo.replace(/\bstate\b/g, 'st').replace(/\bloss\b/g, 'cost').replace(/\/\/.*$/gm, '');
  for (const copy of [demo, disguised]) {
    const found = findDuplicates([...base, { slug: 'qubit', demo: copy, body: 'Qubits. '.repeat(40), translations: {} }], new Set(['qubit/demo.js']));
    assert.equal(found.length, 1);
    assert.equal(found[0].file, 'qubit/demo.js');
    assert.equal(found[0].of, 'gradient-descent/demo.js');
    assert.match(describeDuplicate(found[0]), /qubit\/demo\.js is \d+% the same as entries\/gradient-descent\/demo\.js/);
  }

  // A reshuffled article.
  const shuffled = body.split('\n\n').reverse().join('\n\n').replace(/scores/g, 'values');
  const art = findDuplicates([...base, { slug: 'logits', body: shuffled, translations: {} }], new Set(['logits/index.md']));
  assert.deepEqual(art.map((d) => [d.kind, d.of]), [['article', 'softmax/index.md']]);

  // A "translation" that is the English text.
  const tr = findDuplicates([{ slug: 'softmax', body, translations: { fr: body } }], new Set(['softmax/index.fr.md']));
  assert.deepEqual(tr.map((d) => d.kind), ['translation']);

  // In changed mode, an old duplicate elsewhere doesn't block an unrelated PR.
  const old = [...base, { slug: 'qubit', demo, body: 'Qubits. '.repeat(40), translations: {} }];
  assert.deepEqual(findDuplicates(old, new Set(['softmax/index.fr.md'])), []);
  assert.equal(findDuplicates(old).length, 1, '--all still reports it');
});

import { validatePath } from '../scripts/lib/rules.mjs';

test('learning paths', () => {
  const step = (entry, why = 'Why this step comes here, in a sentence.') => ({ entry, why });
  const ok = { title: 'How neural networks learn', summary: 'From one neuron to the transformer.', steps: [step('perceptron'), step('backpropagation'), step('transformer')] };
  assert.deepEqual(validatePath(ok), []);
  const bad = (p) => assert.ok(validatePath(p).length > 0, JSON.stringify(p));
  bad({ ...ok, steps: ok.steps.slice(0, 2) }); // too short
  bad({ ...ok, steps: [...ok.steps, step('perceptron')] }); // repeated step
  bad({ ...ok, steps: [step('Not A Slug'), ...ok.steps] });
  bad({ ...ok, steps: [step('a-b', 'short'), ...ok.steps] });
  bad({ ...ok, steps: [{ ...step('qubit'), extra: 1 }, ...ok.steps] });
  bad({ ...ok, title: '<b>x</b> path' });
  bad({ ...ok, author: 'me' });
  bad([]);
});

import { demoHeader, demoName, isAllowedEntryFile, placedDemos } from '../scripts/lib/rules.mjs';

test('extra demos: file names, headers, placement', () => {
  assert.ok(isAllowedEntryFile('demo.js'));
  assert.ok(isAllowedEntryFile('demo-bloch-sphere.js'));
  for (const bad of ['demo-.js', 'demo-Bloch.js', 'demo_2.js', 'demos.js', 'demo-a--b.js', 'demo-x.mjs']) assert.ok(!isAllowedEntryFile(bad), bad);
  assert.equal(demoName('demo.js'), 'main');
  assert.equal(demoName('demo-bloch-sphere.js'), 'bloch-sphere');
  assert.deepEqual(demoHeader('// @title Bloch sphere\n// @description Drag it.\nconst x = 1;'), { title: 'Bloch sphere', description: 'Drag it.' });
  assert.deepEqual(demoHeader('const x = 1;\n// @title too late? no, still in the first lines'), { title: 'too late? no, still in the first lines' });
  assert.equal(validateDemo('// @title <b>x</b>\nlet a;', 'demo-x.js').length, 1);
  assert.deepEqual(placedDemos('text\n\n```demo\nbloch-sphere\n```\n\nmore\n```js\ncode\n```'), ['bloch-sphere']);
  const md = 'A'.repeat(220) + '\n\n```demo\nbloch\n```\n';
  assert.deepEqual(validateMarkdown(md, { fileName: 'x/index.md', demoNames: ['main', 'bloch'] }), []);
  assert.equal(validateMarkdown(md, { fileName: 'x/index.md', demoNames: ['main'] }).length, 1);
  assert.equal(validateMarkdown(md + md.slice(220), { fileName: 'x/index.md', demoNames: ['main', 'bloch'] }).length, 1); // placed twice
  // Adding an extra demo to an existing entry is still the content lane.
  assert.deepEqual(classifyPR([add('entries/qubit/demo-bloch-sphere.js')]), { lane: 'content', slug: 'qubit' });
});

test('a copied extra demo is caught, within an entry too', () => {
  const demo = readFileSync(new URL('../entries/gradient-descent/demo.js', import.meta.url), 'utf8');
  const e = (slug, demos) => ({ slug, body: `${slug} `.repeat(60), translations: {}, demos: demos.map(([file, code]) => ({ file, code })) });
  const across = findDuplicates([e('gradient-descent', [['demo.js', demo]]), e('qubit', [['demo-bloch.js', demo]])], new Set(['qubit/demo-bloch.js']));
  assert.deepEqual(across.map((d) => [d.file, d.of]), [['qubit/demo-bloch.js', 'gradient-descent/demo.js']]);
  const within = findDuplicates([e('qubit', [['demo.js', demo], ['demo-again.js', demo]])], new Set(['qubit/demo-again.js']));
  assert.deepEqual(within.map((d) => [d.file, d.of]), [['qubit/demo-again.js', 'qubit/demo.js']]);
});

import { checkMath, findMath } from '../scripts/lib/math.mjs';
import { findDiagrams } from '../scripts/lib/diagrams.mjs';

test('math: what counts as a formula', () => {
  const md = 'It costs $5 and $10. Euler: $e^{i\\pi} + 1 = 0$. In code: `$x$`. A literal \\$3.\n\n$$\n\\sum_i x_i\n$$\n\n```math\na^2\n```\n\n```js\nconst p = "$y$";\n```';
  assert.deepEqual(findMath(md).map((m) => m.tex).sort(), ['\\sum_i x_i', 'a^2', 'e^{i\\pi} + 1 = 0'].sort());
  assert.deepEqual(checkMath('$\\frac{1}{2}$ and $$\n\\int_0^1 x\\,dx\n$$', 'x.md'), []);
  assert.equal(checkMath('broken $\\frac{1}{$ here', 'x.md').length, 1);
  assert.equal(checkMath('no trust: $\\href{javascript:alert(1)}{x}$', 'x.md').length, 0, 'renders as text, without a link');
  // Math isn't mistaken for raw HTML.
  assert.deepEqual(validateMarkdown('A'.repeat(200) + ' where $a<b>c$ holds.', { fileName: 'x.md' }), []);
});

test('diagrams: mermaid blocks are found', () => {
  assert.deepEqual(findDiagrams('text\n\n```mermaid\nflowchart TD\n  A --> B\n```\n\n```js\nx\n```'), ['flowchart TD\n  A --> B']);
});

test('a small edit to an entry\'s text has the shape of a fix; nothing else does', () => {
  const mod = (filename, changes = 2, status = 'modified') => ({ filename, status, changes });
  assert.deepEqual(classifyFix([mod('entries/qubit/index.md', 6)]), { slug: 'qubit', changes: 6 });
  assert.deepEqual(classifyFix([mod('entries/qubit/index.md', 4), mod('entries/qubit/index.fr.md', 4)]), { slug: 'qubit', changes: 8 });
  const no = (files) => assert.equal(classifyFix(files), null, JSON.stringify(files));
  no([]);
  no([mod('entries/qubit/index.md', FIX_MAX_CHANGES + 1)]);
  no([mod('entries/qubit/index.md', 30), mod('entries/qubit/index.fr.md', 30)]);
  no([mod('entries/qubit/meta.yml')]);
  no([mod('entries/qubit/demo.js')]);
  no([mod('entries/qubit/index.md'), mod('entries/softmax/index.md')]);
  no([mod('entries/qubit/index.md'), mod('README.md')]);
  no([mod('entries/qubit/index.md'), { filename: 'entries/qubit/figure.png', status: 'added', changes: 0 }]);
  no([mod('entries/qubit/index.md', 2, 'removed')]);
  no([mod('entries/qubit/index.md', 2, 'renamed')]);
  no([mod('entries/_template/index.md')]);
  no([mod('scripts/lib/rules.mjs')]);
  no([{ filename: 'entries/qubit/index.md', status: 'modified' }]);
});
