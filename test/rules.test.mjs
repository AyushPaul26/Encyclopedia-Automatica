import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyPR, isSafeHref, validateDemo, validateMarkdown, validateMeta } from '../scripts/lib/rules.mjs';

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
