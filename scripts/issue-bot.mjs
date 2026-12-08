// Keep a steady supply of small, well-specified issues, and close the ones that are done.
//
// Issue kinds:
//   wanted       "Write an entry: X"          for terms in wanted.yml with no entry yet
//   demo         "Build a demo: X"            for entries without demo.js
//   translation  "Translate X into French"    for entries missing a translation
//
// Runs from .github/workflows/issues.yml with `issues: write` only. It reads the
// repository but never executes anything from entries/. Issue titles use slugs
// (lowercase letters, digits, dashes), never text from entries, so merged content
// can't make the bot @mention people or write arbitrary text.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import { LANGS } from './lib/rules.mjs';
import { ROOT, listSlugs } from './lib/entries.mjs';
import { client } from './lib/github.mjs';

const CAPS = { wanted: 30, demo: 15, translation: 15 };
const MAX_NEW_PER_RUN = 12;
const BOT = 'github-actions[bot]';
const DRY = process.argv.includes('--dry-run');

const gh = DRY ? null : client();
const REPO = gh?.repo || process.env.GITHUB_REPOSITORY || 'yolo-hipster/Encyclopedia-Automatica';
const BLOB = `https://github.com/${REPO}/blob/main`;

const idify = (s) =>
  String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').slice(0, 60);
const titleCase = (slug) => slug.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());

const LABELS = {
  'good first issue': '7057ff',
  'help wanted': '008672',
  entry: 'b4441f',
  demo: '1c7a82',
  translation: 'd4a72c',
  'needs-review': 'e4e669',
  'no-automerge': '000000',
  'article-quality': 'e99695',
  citation: 'f9d0c4',
  'demo-quality': 'bfdadc',
  'merge-conflict': 'd93f0b',
  'needs-disclosure': 'fbca04',
  'needs-self-review': 'fef2c0',
  'needs-source': 'fef2c0',
  bug: 'd73a4a',
  'entry-bug': 'b60205',
  confirmed: '0e8a16',
  collecting: 'c5def5',
  'copilot-approved': '0e8a16',
  'copilot-changes': 'fbca04',
  'copilot-missing': 'ededed',
  'not-selected': 'cfd3d7',
  stale: 'ededed',
};

// ---------------------------------------------------------------------------
// What should exist
// ---------------------------------------------------------------------------

const slugs = listSlugs();
const has = (slug, file) => existsSync(join(ROOT, 'entries', slug, file));
const wanted = (YAML.parse(readFileSync(join(ROOT, 'wanted.yml'), 'utf8')) || []).map((w) =>
  typeof w === 'string' ? { term: w, slug: idify(w) } : { term: String(w.term), slug: w.slug || idify(w.term) },
);

const tasks = [];
for (const w of wanted) {
  tasks.push({
    kind: 'wanted',
    key: `wanted;${w.slug}`,
    done: has(w.slug, 'index.md'),
    title: `Write an entry: ${w.term}`,
    labels: ['good first issue', 'help wanted', 'entry'],
    body: `Encyclopedia Automatica needs an entry on **${w.term}**.

**What to do**

1. Pick the template for its kind in \`entries/_templates/\` (concept, algorithm, problem, experiment, system or person) and copy it to \`entries/${w.slug}/\`.
2. Fill in \`meta.yml\` (title and a one-sentence summary) and \`index.md\`: an opening paragraph without a heading, then \`##\` sections, as in the [style guide](${BLOB}/.agents/skills/write-article/references/style.md).
3. Optionally add an interactive \`demo.js\`.
4. **Before opening the pull request, grade it yourself:** run the [\`grade-article\`](${BLOB}/.agents/skills/grade-article/SKILL.md) skill (and [\`grade-demo\`](${BLOB}/.agents/skills/grade-demo/SKILL.md) for a demo), fix what it finds, and paste the report into the description under **Self-review (required)**, next to the **AI disclosure**.
5. Open a pull request that only adds files to \`entries/${w.slug}/\`.

If the checks pass and Copilot's automatic review passes it, the pull request is merged automatically after the 24-hour collection window. See [CONTRIBUTING.md](${BLOB}/CONTRIBUTING.md) for the rules.`,
  });
}
for (const slug of slugs) {
  tasks.push({
    kind: 'demo',
    key: `demo;${slug}`,
    done: has(slug, 'demo.js'),
    title: `Build an interactive demo: ${titleCase(slug)}`,
    labels: ['good first issue', 'help wanted', 'demo'],
    body: `The entry [\`entries/${slug}/\`](${BLOB}/entries/${slug}/index.md) has no interactive demo yet.

**What to do**

1. Add \`entries/${slug}/demo.js\`: plain browser JavaScript that draws on \`<canvas id="demo">\` (720×400) and adds controls to \`<div id="controls">\`.
2. **Before opening the pull request, grade it yourself** with the [\`grade-demo\`](${BLOB}/.agents/skills/grade-demo/SKILL.md) skill, fix what it finds, and paste the report into the description under **Self-review (required)**, next to the **AI disclosure**.
3. Open a pull request that only adds that file. It is merged automatically once the checks pass and Copilot's automatic review passes it. (Editing the existing \`meta.yml\`, for example to give the demo a title, is welcome too, but then a human has to review the PR.)

Demos run in a sandbox with no network, no imports and no storage. See the [demo guide](${BLOB}/CONTRIBUTING.md#demos) and \`entries/gradient-descent/demo.js\` for an example.`,
  });
  for (const [lang, name] of Object.entries(LANGS)) {
    tasks.push({
      kind: 'translation',
      key: `translation;${slug};${lang}`,
      done: has(slug, `index.${lang}.md`),
      title: `Translate ${titleCase(slug)} into ${name}`,
      labels: ['good first issue', 'help wanted', 'translation'],
      body: `Translate [\`entries/${slug}/index.md\`](${BLOB}/entries/${slug}/index.md) into ${name}.

**What to do**

1. Add \`entries/${slug}/index.${lang}.md\` with the translated text. Keep the \`##\` headings and the \`entry:\` links as they are.
2. **Before opening the pull request, grade it yourself** with the [\`grade-article\`](${BLOB}/.agents/skills/grade-article/SKILL.md) skill, fix what it finds, and paste the report into the description under **Self-review (required)**, next to the **AI disclosure**.
3. Open a pull request that only adds that file.

If the checks pass and Copilot's automatic review passes it, it is merged automatically. Please translate the text yourself or check a machine translation carefully: readers will see it as the ${name} version of the entry.`,
    });
  }
}

// ---------------------------------------------------------------------------
// Reconcile with GitHub
// ---------------------------------------------------------------------------

const markerOf = (key) => `<!-- automatica:${key} -->`;
const keyFrom = (body) => /<!-- automatica:([a-z0-9;-]+) -->/.exec(body || '')?.[1];

if (DRY) {
  const todo = tasks.filter((t) => !t.done);
  console.log(`${tasks.length} tasks, ${todo.length} not done.`);
  for (const k of Object.keys(CAPS)) console.log(`  ${k}: ${todo.filter((t) => t.kind === k).length} open candidates`);
  console.log('First few:', todo.slice(0, 3).map((t) => t.title));
  process.exit(0);
}

// Labels
const existingLabels = new Set((await gh.paginate('/repos/{repo}/labels')).map((l) => l.name));
for (const [name, color] of Object.entries(LABELS)) {
  if (!existingLabels.has(name)) await gh.request('POST', '/repos/{repo}/labels', { name, color });
}

// Existing bot issues (only trust markers in issues the bot itself opened)
const issues = (await gh.paginate(`/repos/{repo}/issues?state=all&creator=${encodeURIComponent(BOT)}`, 5000)).filter(
  (i) => !i.pull_request && i.user?.login === BOT,
);
const byKey = new Map();
for (const i of issues) {
  const key = keyFrom(i.body);
  if (key) byKey.set(key, i);
}

// Close issues whose task is done.
let closed = 0;
for (const t of tasks) {
  const issue = byKey.get(t.key);
  if (t.done && issue && issue.state === 'open') {
    await gh.request('POST', `/repos/{repo}/issues/${issue.number}/comments`, { body: '🤖 Done. Thank you!' });
    await gh.request('PATCH', `/repos/{repo}/issues/${issue.number}`, { state: 'closed', state_reason: 'completed' });
    issue.state = 'closed';
    closed++;
  }
}

// Open new issues up to the caps. A task gets at most one issue, ever, so closing an issue
// by hand (e.g. a term you don't want) stops it coming back.
const openCount = (kind) => tasks.filter((t) => t.kind === kind && byKey.get(t.key)?.state === 'open').length;
let created = 0;
for (const kind of Object.keys(CAPS)) {
  let room = CAPS[kind] - openCount(kind);
  for (const t of tasks) {
    if (created >= MAX_NEW_PER_RUN || room <= 0) break;
    if (t.kind !== kind || t.done || byKey.has(t.key)) continue;
    const res = await gh.request('POST', '/repos/{repo}/issues', {
      title: t.title,
      body: `${t.body}\n\n${markerOf(t.key)}`,
      labels: t.labels,
    });
    if (!res.ok) {
      console.log(`Could not open "${t.title}": ${res.status}`);
      break;
    }
    byKey.set(t.key, res.data);
    created++;
    room--;
  }
}
console.log(`Closed ${closed} finished issues, opened ${created} new ones.`);
