// The AI disclosure parser used by the auto-merge job.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDisclosure, DISCLOSURE_TEMPLATE } from '../scripts/lib/disclosure.mjs';

const PROMPT = '> Write an encyclopedia entry on dropout, with sources.';
const tick = (label, tools = '', prompt = label === 'No AI' ? '' : PROMPT) =>
  DISCLOSURE_TEMPLATE.replace(`- [ ] **${label}**`, `- [x] **${label}**`)
    .replace('**AI tools and models:**', `**AI tools and models:** ${tools}`)
    .replace(/(\*\*Original prompt:\*\*.*)$/, `$1\n${prompt}`);

test('the untouched template is not a disclosure', () => {
  const d = parseDisclosure(DISCLOSURE_TEMPLATE);
  assert.equal(d.ok, false);
  assert.deepEqual(d.problems, ['no supervision level is ticked']);
});

test('each supervision level is recognised', () => {
  assert.equal(parseDisclosure(tick('No AI')).supervision, 'none');
  assert.equal(parseDisclosure(tick('Human-guided AI', 'Copilot')).supervision, 'guided');
  assert.equal(parseDisclosure(tick('Fully autonomous agent', 'Claude Code (Claude Opus 5.5)')).supervision, 'autonomous');
});

test('"No AI" needs no tools; AI levels must name them', () => {
  assert.equal(parseDisclosure(tick('No AI')).ok, true);
  assert.equal(parseDisclosure(tick('No AI', 'none')).ok, true);
  for (const empty of ['', 'none', 'N/A', '-', '?', 'TBD']) {
    const d = parseDisclosure(tick('Human-guided AI', empty));
    assert.equal(d.ok, false, JSON.stringify(empty));
    assert.deepEqual(d.problems, ['the AI tools and models are not named']);
  }
  const d = parseDisclosure(tick('Fully autonomous agent', 'Codex'));
  assert.equal(d.ok, true);
  assert.equal(d.tools, 'Codex');
});

test('the hint inside the HTML comment does not count as naming a tool', () => {
  // The template's own comment says "e.g. Claude Code …": that is not an answer.
  assert.equal(parseDisclosure(tick('Human-guided AI')).ok, false);
});

test('ticking two levels is rejected', () => {
  const body = tick('Human-guided AI', 'Copilot').replace('- [ ] **Fully autonomous agent**', '- [X] **Fully autonomous agent**');
  assert.deepEqual(parseDisclosure(body).problems, ['more than one supervision level is ticked']);
});

test('a hand-written block without the template wording still works', () => {
  const body = 'Adds an entry on dropout.\r\n\r\n* [x] Fully autonomous agent\r\nAI tools and models: Gemini via Antigravity\r\nOriginal prompt: pick an open "Write an entry" issue and write it\r\n';
  const d = parseDisclosure(body);
  assert.equal(d.ok, true);
  assert.equal(d.supervision, 'autonomous');
});

test('a box ticked only inside an HTML comment does not count', () => {
  assert.equal(parseDisclosure('<!-- - [x] **No AI** -->').ok, false);
  assert.equal(parseDisclosure(null).ok, false);
});

test('AI levels must give the original prompt; "No AI" need not', () => {
  assert.equal(parseDisclosure(tick('No AI')).ok, true);
  for (const missing of ['', 'n/a', '> see above', '```\n```']) {
    const d = parseDisclosure(tick('Human-guided AI', 'Copilot', missing));
    assert.equal(d.ok, false, JSON.stringify(missing));
    assert.deepEqual(d.problems, ['the original prompt is missing']);
  }
});

test('the original prompt can be a quote, a code block, or text on the same line', () => {
  const quoted = parseDisclosure(tick('Fully autonomous agent', 'Codex', '> Translate the perceptron entry\n> into French, faithfully.'));
  assert.equal(quoted.ok, true);
  assert.equal(quoted.prompt, 'Translate the perceptron entry\ninto French, faithfully.');

  const fenced = parseDisclosure(tick('Human-guided AI', 'Cursor', '```\nAdd a demo for k-means with a slider for k\n```'));
  assert.equal(fenced.prompt, 'Add a demo for k-means with a slider for k');

  const inline = parseDisclosure('- [x] Human-guided AI\nAI tools and models: Copilot\nOriginal prompt: explain the Bohr effect in plain words');
  assert.equal(inline.ok, true);
});

test('the prompt stops at the next heading, and the template hint is not a prompt', () => {
  const d = parseDisclosure(tick('Human-guided AI', 'Copilot', '') + '\n\n### Notes\nThis paragraph is long but is not the prompt.');
  assert.deepEqual(d.problems, ['the original prompt is missing']);
});

test('the PR template carries exactly the block the bot asks for', async () => {
  const { readFile } = await import('node:fs/promises');
  const template = await readFile(new URL('../.github/pull_request_template.md', import.meta.url), 'utf8');
  assert.ok(template.includes(DISCLOSURE_TEMPLATE), 'update .github/pull_request_template.md and scripts/lib/disclosure.mjs together');
});

test('maintainers may leave out the prompt, but not the supervision level or tools', () => {
  const noPrompt = tick('Fully autonomous agent', 'Claude Code', '');
  assert.deepEqual(parseDisclosure(noPrompt).problems, ['the original prompt is missing']);
  assert.equal(parseDisclosure(noPrompt, { requirePrompt: false }).ok, true);
  assert.deepEqual(parseDisclosure(tick('Fully autonomous agent', '', ''), { requirePrompt: false }).problems, ['the AI tools and models are not named']);
  assert.deepEqual(parseDisclosure(DISCLOSURE_TEMPLATE, { requirePrompt: false }).problems, ['no supervision level is ticked']);
});
