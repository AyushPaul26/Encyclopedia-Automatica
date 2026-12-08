// Runs scripts/automerge.mjs against a fake GitHub API and checks what it does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { DISCLOSURE_TEMPLATE } from '../scripts/lib/disclosure.mjs';
import { RUBRICS } from '../scripts/lib/selfreview.mjs';

const sha = (n) => String(n).padStart(2, '0').repeat(32);
const disclosed = DISCLOSURE_TEMPLATE.replace('- [ ] **Fully autonomous agent**', '- [x] **Fully autonomous agent**').replace(
  '**AI tools and models:**',
  '**AI tools and models:** Some Agent 1.0',
);
const gradeReport = (kind) =>
  [`## ${RUBRICS[kind].heading}: entries/x/`, '', 'Verdict: **pass**', '', '| Criterion | Score | Reason |', '|---|---|---|', ...RUBRICS[kind].criteria.map((c) => `| ${c} | 4 | ok |`)].join('\n');
const reviewed = `${disclosed}\n\n${gradeReport('article')}\n\n${gradeReport('demo')}`;
const labelled = (calls, n) => calls.filter((c) => c.method === 'POST' && c.path === `/repos/o/r/issues/${n}/labels`).flatMap((c) => c.body.labels);

/**
 * prs: list of PR objects; files: { [number]: files }; checks: { [sha]: check_runs };
 * reviews: { [number]: reviews }. A PR with no entry in `reviews` has a maintainer approval and a clean
 * Copilot review of its head commit.
 */
async function run({ prs, files = {}, checks = {}, reviews = {}, issues = {}, env = {} }) {
  const calls = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const url = new URL(req.url, 'http://x');
      const p = url.pathname;
      calls.push({ method: req.method, path: p, body: body ? JSON.parse(body) : null });
      const json = (code, data) => res.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
      let m;
      if (req.method === 'GET' && p === '/repos/o/r/pulls') return json(200, prs);
      if (req.method === 'GET' && (m = /\/pulls\/(\d+)\/files$/.exec(p))) return json(200, files[m[1]] || []);
      if (req.method === 'GET' && (m = /\/pulls\/(\d+)\/reviews$/.exec(p))) return json(200, reviews[m[1]] || [approval(sha(Number(m[1]))), copilotOk(sha(Number(m[1])))]);
      if (req.method === 'GET' && (m = /\/pulls\/(\d+)$/.exec(p))) return json(200, prs.find((x) => x.number === Number(m[1])));
      if (req.method === 'GET' && (m = /\/commits\/([0-9a-f]+)\/check-runs$/.exec(p))) {
        // Like GitHub, honour ?check_name= and then page the result with ?per_page= and ?page=.
        // A run without a name is the CI `check` job.
        const wanted = url.searchParams.get('check_name');
        const size = Number(url.searchParams.get('per_page') || 30);
        const page = Number(url.searchParams.get('page') || 1);
        const all = (checks[m[1]] || []).filter((r) => !wanted || (r.name || 'check') === wanted);
        return json(200, { total_count: all.length, check_runs: all.slice((page - 1) * size, page * size) });
      }
      if (req.method === 'GET' && (m = /\/issues\/(\d+)$/.exec(p))) return issues[m[1]] ? json(200, issues[m[1]]) : json(404, {});
      if (req.method === 'PUT' && /\/merge$/.test(p)) return json(200, { sha: 'merged' });
      return json(201, {});
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const out = await new Promise((resolve) =>
    execFile(
      'node',
      ['scripts/automerge.mjs'],
      { env: { PATH: process.env.PATH, GITHUB_TOKEN: 't', GITHUB_REPOSITORY: 'o/r', GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`, ...env } },
      (err, stdout, stderr) => resolve({ code: err?.code || 0, stdout, stderr }),
    ),
  );
  server.close();
  return { calls, ...out };
}

const pr = (n, extra = {}) => ({
  number: n,
  draft: false,
  mergeable: true,
  user: { login: 'someone' },
  author_association: 'NONE',
  body: reviewed,
  labels: [],
  head: { sha: sha(n) },
  base: { ref: 'main', repo: { default_branch: 'main' } },
  ...extra,
});
const review = (state, commit_id, login = 'maintainer', author_association = 'OWNER') => ({ state, commit_id, user: { login }, author_association });
const approval = (commit_id, login, assoc) => review('APPROVED', commit_id, login, assoc);
// Copilot's review, as GitHub posts it: a comment review from its bot account with a verdict heading.
const COPILOT = { login: 'copilot-pull-request-reviewer[bot]', type: 'Bot' };
const icon = (severity) => `<picture><source srcset="x.svg"><img src="x.png" alt="${severity} severity" width="62"></picture>`;
const copilotOk = (commit_id) => ({ state: 'COMMENTED', commit_id, user: COPILOT, author_association: 'NONE', body: '<!-- ccr-overview-v2 -->\n\n### 🟢 Approval recommended\n\nNothing to report.\n\n**No open issues** 🎉' });
const copilotChanges = (commit_id, ...severities) => ({
  state: 'COMMENTED',
  commit_id,
  user: COPILOT,
  author_association: 'NONE',
  body: `<!-- ccr-overview-v2 -->\n\n### 🟡 Changes recommended\n\nSummary.\n\n<details open>\n<summary><strong>${severities.length} open issue${severities.length === 1 ? '' : 's'}</strong></summary>\n\n${severities.map((v, i) => `- ${icon(v)} [Issue ${i}](https://example.org/${i}) · New`).join('\n')}\n</details>`,
});
const green = [{ app: { slug: 'github-actions' }, status: 'completed', conclusion: 'success' }];
const added = (filename) => ({ filename, status: 'added' });
const merges = (calls) => calls.filter((c) => c.method === 'PUT').map((c) => c.path);

test('a burst of content PRs with green CI all merge in one sweep', async () => {
  const prs = [1, 2, 3, 4, 5].map((n) => pr(n));
  const files = Object.fromEntries(prs.map((p) => [p.number, [added(`entries/e${p.number}/index.md`), added(`entries/e${p.number}/meta.yml`)]]));
  const checks = Object.fromEntries(prs.map((p) => [p.head.sha, green]));
  const { calls, code } = await run({ prs, files, checks });
  assert.equal(code, 0);
  assert.equal(merges(calls).length, 5);
  const m = calls.find((c) => c.method === 'PUT' && c.path.endsWith('/pulls/3/merge'));
  assert.equal(m.body.sha, sha(3), 'merges exactly the checked commit');
  const dispatched = calls.filter((c) => c.path.endsWith('/dispatches')).map((c) => c.path);
  assert.deepEqual(dispatched, ['/repos/o/r/actions/workflows/deploy.yml/dispatches', '/repos/o/r/actions/workflows/issues.yml/dispatches']);
});

test('PRs whose CI is pending, failed, or from another app are left alone', async () => {
  const prs = [pr(1), pr(2), pr(3), pr(4)];
  const files = Object.fromEntries(prs.map((p) => [p.number, [added(`entries/e${p.number}/index.md`)]]));
  const checks = {
    [sha(1)]: [{ app: { slug: 'github-actions' }, status: 'in_progress', conclusion: null }],
    [sha(2)]: [{ app: { slug: 'github-actions' }, status: 'completed', conclusion: 'failure' }],
    [sha(3)]: [{ app: { slug: 'some-other-app' }, status: 'completed', conclusion: 'success' }],
  };
  const { calls } = await run({ prs, files, checks });
  assert.equal(merges(calls).length, 0);
  assert.ok(!calls.some((c) => c.path.endsWith('/dispatches')));
});

test('engine-lane PRs are labelled and commented once, never merged', async () => {
  const p = pr(7);
  const files = { 7: [added('entries/x/index.md'), { filename: '.github/workflows/ci.yml', status: 'modified' }] };
  const { calls } = await run({ prs: [p], files, checks: { [p.head.sha]: green } });
  assert.equal(merges(calls).length, 0);
  assert.ok(calls.some((c) => c.path === '/repos/o/r/issues/7/labels' && c.body.labels[0] === 'needs-review'));
  assert.ok(calls.some((c) => c.path === '/repos/o/r/issues/7/comments'));

  const again = await run({ prs: [pr(7, { labels: [{ name: 'needs-review' }] })], files, checks: { [p.head.sha]: green } });
  assert.ok(!again.calls.some((c) => c.method !== 'GET'), 'already labelled: left alone');
});

test('editing an existing entry is not merged', async () => {
  const p = pr(8);
  const { calls } = await run({ prs: [p], files: { 8: [{ filename: 'entries/perceptron/index.md', status: 'modified' }] }, checks: { [p.head.sha]: green } });
  assert.equal(merges(calls).length, 0);
});

test('drafts, no-automerge and PRs to other branches are skipped', async () => {
  const prs = [pr(1, { draft: true }), pr(2, { labels: [{ name: 'no-automerge' }] }), pr(3, { base: { ref: 'dev', repo: { default_branch: 'main' } } })];
  const files = Object.fromEntries(prs.map((p) => [p.number, [added(`entries/e${p.number}/index.md`)]]));
  const checks = Object.fromEntries(prs.map((p) => [p.head.sha, green]));
  const { calls } = await run({ prs, files, checks });
  assert.ok(!calls.some((c) => c.method !== 'GET'));
});

test('a conflicting PR is labelled and commented once, then merged when fixed', async () => {
  const files = { 9: [added('entries/x/index.md')] };
  const first = await run({ prs: [pr(9, { mergeable: false })], files, checks: { [sha(9)]: green } });
  assert.equal(merges(first.calls).length, 0);
  assert.ok(first.calls.some((c) => c.path === '/repos/o/r/issues/9/labels' && c.body.labels[0] === 'merge-conflict'));

  const second = await run({ prs: [pr(9, { mergeable: false, labels: [{ name: 'merge-conflict' }] })], files, checks: { [sha(9)]: green } });
  assert.ok(!second.calls.some((c) => c.path.endsWith('/comments')), 'no repeated comment');

  const fixed = await run({ prs: [pr(9, { labels: [{ name: 'merge-conflict' }] })], files, checks: { [sha(9)]: green } });
  assert.equal(merges(fixed.calls).length, 1);
  assert.ok(fixed.calls.some((c) => c.method === 'DELETE' && c.path.endsWith('/labels/merge-conflict')));
});

test('a run stops after MAX_MERGES', async () => {
  const prs = [1, 2, 3, 4].map((n) => pr(n));
  const files = Object.fromEntries(prs.map((p) => [p.number, [added(`entries/e${p.number}/index.md`)]]));
  const checks = Object.fromEntries(prs.map((p) => [p.head.sha, green]));
  const { calls } = await run({ prs, files, checks, env: { MAX_MERGES: '2' } });
  assert.equal(merges(calls).length, 2);
});

test('a huge engine-lane PR gets a short comment', async () => {
  const p = pr(7);
  const files = { 7: Array.from({ length: 500 }, (_, i) => ({ filename: `src/f${i}.js`, status: 'added' })) };
  const { calls } = await run({ prs: [p], files, checks: { [p.head.sha]: green } });
  const c = calls.find((x) => x.path === '/repos/o/r/issues/7/comments');
  assert.ok(c.body.body.length < 3000, `${c.body.body.length} chars`);
  assert.match(c.body.body, /and \d+ more/);
});

test("a content PR is merged on Copilot's verdict alone, and not without it", async () => {
  const prs = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => pr(n));
  const files = Object.fromEntries(prs.map((p) => [p.number, [added(`entries/e${p.number}/index.md`)]]));
  const checks = Object.fromEntries(prs.map((p) => [p.head.sha, green]));
  const typed = { ...copilotOk(sha(5)), user: { login: 'someone-else', type: 'User' } };
  const reviews = {
    1: [copilotOk(sha(1))], // Copilot passed it; no maintainer has looked
    2: [copilotChanges(sha(2), 'Low', 'Low')], // only nits
    3: [approval(sha(3))], // a maintainer approved, but there is no Copilot review
    4: [copilotOk(sha(99))], // Copilot passed an older commit
    5: [typed], // a person pasted Copilot's words
    6: [copilotChanges(sha(6), 'Low', 'Medium')], // something above a nit
    7: [copilotChanges(sha(7), 'High')],
    8: [{ ...copilotOk(sha(8)), body: 'I looked at this and it seems fine.' }], // a review the bot can't read
    9: [copilotOk(sha(9)), review('CHANGES_REQUESTED', sha(9))], // Copilot passed it, a maintainer said no
  };
  const { calls, code } = await run({ prs, files, checks, reviews });
  assert.equal(code, 0);
  assert.deepEqual(merges(calls).sort(), ['/repos/o/r/pulls/1/merge', '/repos/o/r/pulls/2/merge']);
  assert.deepEqual(labelled(calls, 1), ['copilot-approved']);
  assert.deepEqual(labelled(calls, 2), ['copilot-approved']);
  for (const n of [3, 4, 5, 8]) {
    assert.deepEqual(labelled(calls, n), ['copilot-missing'], `#${n}`);
    assert.equal(told(calls, n), '', `#${n} gets a label, not a comment`);
  }
  for (const n of [6, 7]) {
    assert.deepEqual(labelled(calls, n), ['copilot-changes'], `#${n}`);
    assert.match(told(calls, n), /recommends changes that go beyond small notes/);
  }
  assert.deepEqual(labelled(calls, 9), ['copilot-approved'], 'the verdict is recorded even when a maintainer blocks');
});

test('Copilot said changes once: told once, and merged after a push that it passes', async () => {
  const p = pr(1, { labels: [{ name: 'copilot-changes' }] });
  const base = { prs: [p], files: { 1: [added('entries/x/index.md')] }, checks: { [sha(1)]: green } };
  let r = await run({ ...base, reviews: { 1: [copilotChanges(sha(1), 'Medium')] } });
  assert.deepEqual(merges(r.calls), []);
  assert.equal(told(r.calls, 1), '', 'already labelled, so no second comment');
  r = await run({ ...base, reviews: { 1: [copilotChanges(sha(98), 'Medium'), copilotOk(sha(1))] } });
  assert.deepEqual(merges(r.calls), ['/repos/o/r/pulls/1/merge']);
  assert.ok(r.calls.some((c) => c.method === 'DELETE' && c.path.endsWith('/labels/copilot-changes')));
});

test("a maintainer's latest review can still block a content PR", async () => {
  const prs = [pr(1), pr(2)];
  const files = { 1: [added('entries/a/index.md')], 2: [added('entries/b/index.md')] };
  const checks = { [sha(1)]: green, [sha(2)]: green };
  const reviews = {
    1: [copilotOk(sha(1)), review('CHANGES_REQUESTED', sha(98)), review('COMMENTED', sha(1)), approval(sha(1))], // changes requested, then fixed and approved
    2: [copilotOk(sha(2)), approval(sha(2)), review('CHANGES_REQUESTED', sha(2))], // approved, then changed their mind
  };
  const { calls } = await run({ prs, files, checks, reviews });
  assert.deepEqual(merges(calls), ['/repos/o/r/pulls/1/merge']);
});

test("a maintainer's own content PR needs Copilot's verdict too, but no approval", async () => {
  const p = pr(4, { author_association: 'OWNER' });
  const base = { prs: [p], files: { 4: [added('entries/x/index.md')] }, checks: { [p.head.sha]: green } };
  let r = await run({ ...base, reviews: { 4: [] } });
  assert.deepEqual(merges(r.calls), []);
  assert.deepEqual(labelled(r.calls, 4), ['copilot-missing']);
  r = await run({ ...base, reviews: { 4: [copilotOk(sha(4))] } });
  assert.equal(merges(r.calls).length, 1);
});

test('an approved engine-lane PR is still not merged', async () => {
  const p = pr(7);
  const files = { 7: [{ filename: 'scripts/automerge.mjs', status: 'modified' }] };
  const { calls } = await run({ prs: [p], files, checks: { [p.head.sha]: green } });
  assert.equal(merges(calls).length, 0);
});

test('a PR without the AI disclosure is asked once, labelled undisclosed, and merged all the same', async () => {
  const files = { 5: [added('entries/x/index.md')] };
  const checks = { [sha(5)]: green };
  const body = `Adds an entry.\n\n${gradeReport('article')}`;
  const first = await run({ prs: [pr(5, { body })], files, checks });
  assert.deepEqual(merges(first.calls), ['/repos/o/r/pulls/5/merge']);
  assert.ok(first.calls.some((c) => c.path === '/repos/o/r/issues/5/labels' && c.body.labels[0] === 'undisclosed'));
  const asks = (calls) => calls.filter((c) => c.path === '/repos/o/r/issues/5/comments' && /AI tools and models/.test(c.body.body));
  const notes = asks(first.calls);
  assert.equal(notes.length, 1);
  assert.match(notes[0].body.body, /Fully autonomous agent/);
  assert.match(notes[0].body.body, /doesn't hold anything up/);
  assert.doesNotMatch(notes[0].body.body, /prompt/i);
  assert.ok(!notes[0].body.body.includes('Adds an entry'), 'does not echo the description');

  // Still open on a later run (held by something else): no second ask, and the untouched template is not a disclosure.
  const again = await run({ prs: [pr(5, { body: `${DISCLOSURE_TEMPLATE}\n\n${gradeReport('article')}`, labels: [{ name: 'undisclosed' }] })], files, checks });
  assert.equal(merges(again.calls).length, 1);
  assert.equal(asks(again.calls).length, 0, 'asked once');
  assert.ok(!labelled(again.calls, 5).includes('undisclosed'));

  // The description gains the disclosure: the label comes off.
  const fixed = await run({ prs: [pr(5, { labels: [{ name: 'undisclosed' }] })], files, checks });
  assert.equal(merges(fixed.calls).length, 1);
  assert.ok(fixed.calls.some((c) => c.method === 'DELETE' && c.path.endsWith('/labels/undisclosed')));
});

test('the disclosure label is kept right on PRs the bot will not merge: red CI and the engine lane', async () => {
  const red = [{ name: 'check', status: 'completed', conclusion: 'failure', app: { slug: 'github-actions' } }];
  const prs = [pr(1, { body: '' }), pr(2, { labels: [{ name: 'undisclosed' }] }), pr(3, { body: '' })];
  const files = { 1: [added('entries/a/index.md')], 2: [added('entries/b/index.md')], 3: [added('scripts/x.mjs')] };
  const { calls } = await run({ prs, files, checks: { [sha(1)]: red, [sha(2)]: red, [sha(3)]: green } });
  assert.deepEqual(merges(calls), []);
  assert.deepEqual(labelled(calls, 1), ['undisclosed']);
  assert.ok(calls.some((c) => c.method === 'DELETE' && c.path === '/repos/o/r/issues/2/labels/undisclosed'));
  assert.deepEqual(labelled(calls, 3), ['undisclosed', 'needs-review']);
});

test('the retired needs-disclosure label is removed and no longer holds a PR', async () => {
  const p = pr(6, { body: gradeReport('article'), labels: [{ name: 'needs-disclosure' }, { name: 'undisclosed' }] });
  const { calls } = await run({ prs: [p], files: { 6: [added('entries/y/index.md')] }, checks: { [p.head.sha]: green } });
  assert.equal(merges(calls).length, 1);
  assert.ok(calls.some((c) => c.method === 'DELETE' && c.path.endsWith('/labels/needs-disclosure')));
});

test('a disclosed and reviewed PR merges without being asked or labelled undisclosed', async () => {
  const p = pr(8);
  const { calls } = await run({ prs: [p], files: { 8: [added('entries/z/index.md')] }, checks: { [p.head.sha]: green } });
  assert.equal(merges(calls).length, 1);
  assert.ok(!labelled(calls, 8).includes('undisclosed'));
  assert.ok(!calls.some((c) => c.path === '/repos/o/r/issues/8/comments' && /AI tools and models/.test(c.body.body)));
});

test('a content PR without a self-review is labelled and commented once, then merged when fixed', async () => {
  const files = { 3: [added('entries/x/index.md'), added('entries/x/demo.js')] };
  const checks = { [sha(3)]: green };
  const first = await run({ prs: [pr(3, { body: disclosed })], files, checks });
  assert.equal(merges(first.calls).length, 0);
  assert.ok(first.calls.some((c) => c.path === '/repos/o/r/issues/3/labels' && c.body.labels[0] === 'needs-self-review'));
  const note = first.calls.find((c) => c.path === '/repos/o/r/issues/3/comments');
  assert.match(note.body.body, /grade-article/);
  assert.match(note.body.body, /grade-demo/);

  const again = await run({ prs: [pr(3, { body: disclosed, labels: [{ name: 'needs-self-review' }] })], files, checks });
  assert.ok(!again.calls.some((c) => c.method !== 'GET'), 'no repeated comment');

  const fixed = await run({ prs: [pr(3, { labels: [{ name: 'needs-self-review' }] })], files, checks });
  assert.equal(merges(fixed.calls).length, 1);
  assert.ok(fixed.calls.some((c) => c.method === 'DELETE' && c.path.endsWith('/labels/needs-self-review')));
});

test('the self-review is still required when the disclosure is missing', async () => {
  const p = pr(4, { body: 'Adds an entry.' });
  const { calls } = await run({ prs: [p], files: { 4: [added('entries/y/index.md')] }, checks: { [p.head.sha]: green } });
  assert.equal(merges(calls).length, 0);
  const labels = calls.filter((c) => c.path === '/repos/o/r/issues/4/labels').map((c) => c.body.labels[0]);
  assert.deepEqual(labels, ['undisclosed', 'needs-self-review']);
});

// ---------------------------------------------------------------------------
// Best of several
// ---------------------------------------------------------------------------
const graded = (score) =>
  [`## ${RUBRICS.article.heading}: entries/x/`, '', 'Verdict: **pass**', '', '| Criterion | Score | Reason |', '|---|---|---|', ...RUBRICS.article.criteria.map((c) => `| ${c} | ${score} | ok |`)].join('\n');
const entryFiles = (slug) => [added(`entries/${slug}/index.md`), added(`entries/${slug}/meta.yml`)];
const rivals = () => ({
  prs: [pr(1, { created_at: '2026-12-08T06:00:00Z' }), pr(2, { created_at: '2026-12-08T09:00:00Z' })],
  files: { 1: entryFiles('x'), 2: entryFiles('x') },
  checks: { [sha(1)]: green, [sha(2)]: green },
  reviews: { 1: [copilotOk(sha(1)), { ...approval(sha(1)), body: graded(4) }], 2: [copilotOk(sha(2)), { ...approval(sha(2)), body: graded(5) }] },
});
const told = (calls, n) => calls.filter((c) => c.method === 'POST' && c.path === `/repos/o/r/issues/${n}/comments`).map((c) => c.body.body).join('\n');

test('attempts at the same entry are collected for 24 hours before anything merges', async () => {
  const r = await run({ ...rivals(), env: { AUTOMERGE_NOW: '2026-12-08T20:00:00Z' } });
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(merges(r.calls), []);
  assert.deepEqual(labelled(r.calls, 1), ['copilot-approved', 'collecting']);
  assert.deepEqual(labelled(r.calls, 2), ['copilot-approved', 'collecting']);
  assert.match(told(r.calls, 2), /collected until \*\*2026-12-09 06:00 UTC\*\*/);
});

test('an attempt already told it is being collected is not told again', async () => {
  const w = rivals();
  w.prs.forEach((p) => (p.labels = [{ name: 'collecting' }]));
  const r = await run({ ...w, env: { AUTOMERGE_NOW: '2026-12-08T20:00:00Z' } });
  assert.equal(told(r.calls, 1), '');
});

test('after the window, the best-reviewed attempt is merged and the other is labelled, not closed', async () => {
  const r = await run({ ...rivals(), env: { AUTOMERGE_NOW: '2026-12-09T07:00:00Z' } });
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(merges(r.calls), ['/repos/o/r/pulls/2/merge']);
  assert.match(told(r.calls, 2), /chosen from 2 attempts/);
  assert.deepEqual(labelled(r.calls, 1), ['copilot-approved', 'not-selected']);
  assert.match(told(r.calls, 1), /#2 was merged on its review grade/);
  assert.ok(!r.calls.some((c) => c.method === 'PATCH'), 'nothing is closed');
});

test('on equal grades the earliest attempt wins, and an unapproved attempt cannot', async () => {
  const w = rivals();
  w.reviews[2][1].body = graded(4);
  let r = await run({ ...w, env: { AUTOMERGE_NOW: '2026-12-09T07:00:00Z' } });
  assert.deepEqual(merges(r.calls), ['/repos/o/r/pulls/1/merge']);
  w.reviews[1] = [review('COMMENTED', sha(1))]; // no verdict from Copilot on this one, so it isn't in the running
  r = await run({ ...w, env: { AUTOMERGE_NOW: '2026-12-09T10:00:00Z' } });
  assert.deepEqual(merges(r.calls), ['/repos/o/r/pulls/2/merge']);
});

test("without a maintainer's grade, the attempt Copilot left the fewest notes on wins", async () => {
  const w = rivals();
  w.reviews = { 1: [copilotChanges(sha(1), 'Low', 'Low')], 2: [copilotOk(sha(2))] };
  let r = await run({ ...w, env: { AUTOMERGE_NOW: '2026-12-09T07:00:00Z' } });
  assert.deepEqual(merges(r.calls), ['/repos/o/r/pulls/2/merge']);
  assert.match(told(r.calls, 1), /fewest notes from Copilot's review or being the earliest/);
  w.reviews[2] = [copilotChanges(sha(2), 'Low', 'Low')];
  r = await run({ ...w, env: { AUTOMERGE_NOW: '2026-12-09T07:00:00Z' } });
  assert.deepEqual(merges(r.calls), ['/repos/o/r/pulls/1/merge'], 'equal notes: the earliest');
});

test('a not-selected pull request is left alone afterwards', async () => {
  const r = await run({ prs: [pr(1, { labels: [{ name: 'not-selected' }], mergeable: false })], files: { 1: entryFiles('x') }, checks: { [sha(1)]: green } });
  assert.deepEqual(merges(r.calls), []);
  assert.equal(told(r.calls, 1), '');
});

test("a maintainer's pull request neither waits nor competes; different translations don't compete", async () => {
  const r = await run({
    prs: [
      pr(1, { created_at: '2026-12-08T06:00:00Z', author_association: 'OWNER' }),
      pr(2, { created_at: '2026-12-01T06:00:00Z' }),
      pr(3, { created_at: '2026-12-01T07:00:00Z' }),
    ],
    files: { 1: entryFiles('x'), 2: [added('entries/y/index.fr.md')], 3: [added('entries/y/index.es.md')] },
    checks: { [sha(1)]: green, [sha(2)]: green, [sha(3)]: green },
    env: { AUTOMERGE_NOW: '2026-12-08T07:00:00Z' },
  });
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(merges(r.calls).sort(), ['/repos/o/r/pulls/1/merge', '/repos/o/r/pulls/2/merge', '/repos/o/r/pulls/3/merge']);
});

// ---------------------------------------------------------------------------
// The fix lane
// ---------------------------------------------------------------------------
const edit = (filename, changes = 4) => ({ filename, status: 'modified', changes });
const bug = (slug, labels = ['bug', 'entry-bug', 'confirmed'], extra = {}) => ({ number: 40, state: 'open', title: `[bug] ${slug}: the year is wrong`, labels: labels.map((name) => ({ name })), ...extra });
const fixBody = `${disclosed}\n\nCloses #40\n\nSource: https://example.org/a-reliable-work`;
const fix = (extra = {}) => ({
  prs: [pr(9, { body: fixBody, ...extra })],
  files: { 9: [edit('entries/qubit/index.md')] },
  checks: { [sha(9)]: green },
  issues: { 40: bug('qubit') },
});

test('a small fix for a confirmed bug is merged without a self-review', async () => {
  const r = await run(fix());
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(merges(r.calls), ['/repos/o/r/pulls/9/merge']);
  const m = r.calls.find((c) => c.method === 'PUT');
  assert.equal(m.body.commit_title, 'entries/qubit: fix #40 (#9)');
  assert.equal(m.body.sha, sha(9));
});

test('an edit is not merged unless the bug is open, confirmed and about that entry', async () => {
  const not = async (issues, why) => {
    const r = await run({ ...fix(), issues });
    assert.deepEqual(merges(r.calls), [], why);
    assert.deepEqual(labelled(r.calls, 9), ['needs-review'], why);
    assert.match(told(r.calls, 9), /fixes a confirmed bug/, why);
  };
  await not({}, 'no such issue');
  await not({ 40: bug('qubit', ['bug', 'entry-bug']) }, 'not confirmed');
  await not({ 40: bug('qubit', ['confirmed']) }, 'confirmed, but not an entry bug');
  await not({ 40: bug('softmax') }, 'a bug about another entry');
  await not({ 40: bug('qubit', undefined, { state: 'closed' }) }, 'already closed');
  await not({ 40: bug('qubit', undefined, { pull_request: {} }) }, 'a pull request, not an issue');
});

test('an edit that is too large, or touches anything but the text, waits for a human', async () => {
  let r = await run({ ...fix(), files: { 9: [edit('entries/qubit/index.md', 41)] } });
  assert.deepEqual(merges(r.calls), []);
  assert.deepEqual(labelled(r.calls, 9), ['needs-review']);
  r = await run({ ...fix(), files: { 9: [edit('entries/qubit/index.md'), edit('entries/qubit/meta.yml')] } });
  assert.deepEqual(merges(r.calls), []);
  r = await run({ ...fix(), files: { 9: [edit('entries/qubit/index.md'), edit('scripts/automerge.mjs')] } });
  assert.deepEqual(merges(r.calls), []);
});

test('a fix needs a source and an approval; the disclosure is only asked for', async () => {
  let r = await run(fix({ body: `${disclosed}\n\nCloses #40` }));
  assert.deepEqual(merges(r.calls), []);
  assert.deepEqual(labelled(r.calls, 9), ['needs-source']);
  r = await run(fix({ body: 'Closes #40\n\nSource: https://example.org/x' }));
  assert.deepEqual(merges(r.calls), ['/repos/o/r/pulls/9/merge']);
  assert.deepEqual(labelled(r.calls, 9), ['undisclosed']);
  r = await run({ ...fix(), reviews: { 9: [review('COMMENTED', sha(9))] } });
  assert.deepEqual(merges(r.calls), []);
  r = await run({ ...fix(), reviews: { 9: [review('CHANGES_REQUESTED', sha(9))] } });
  assert.deepEqual(merges(r.calls), []);
});

test('several fixes for one bug are collected, then the earliest approved one is merged', async () => {
  const w = {
    prs: [pr(9, { body: fixBody, created_at: '2026-12-08T06:00:00Z' }), pr(10, { body: fixBody, created_at: '2026-12-08T08:00:00Z' })],
    files: { 9: [edit('entries/qubit/index.md')], 10: [edit('entries/qubit/index.md', 6)] },
    checks: { [sha(9)]: green, [sha(10)]: green },
    issues: { 40: bug('qubit') },
  };
  let r = await run({ ...w, env: { AUTOMERGE_NOW: '2026-12-08T12:00:00Z' } });
  assert.deepEqual(merges(r.calls), []);
  assert.match(told(r.calls, 10), /Fixes for #40 are collected until/);
  r = await run({ ...w, env: { AUTOMERGE_NOW: '2026-12-09T07:00:00Z' } });
  assert.deepEqual(merges(r.calls), ['/repos/o/r/pulls/9/merge']);
  assert.deepEqual(labelled(r.calls, 10), ['not-selected']);
  r = await run({ ...w, reviews: { 9: [review('CHANGES_REQUESTED', sha(9))] }, env: { AUTOMERGE_NOW: '2026-12-09T07:00:00Z' } });
  assert.deepEqual(merges(r.calls), ['/repos/o/r/pulls/10/merge'], 'the reviewer chooses by approving');
});

test('adding files is still the content lane, with or without a bug', async () => {
  const r = await run({ ...fix(), files: { 9: [added('entries/qubit/demo.js')] }, prs: [pr(9)] });
  assert.deepEqual(merges(r.calls), ['/repos/o/r/pulls/9/merge']);
});

// ---------------------------------------------------------------------------
// Waiting for Copilot's review
// ---------------------------------------------------------------------------
const ci = (completed_at) => ({ name: 'check', app: { slug: 'github-actions' }, status: 'completed', conclusion: 'success', completed_at });
const copilot = (status, conclusion = null) => ({ name: 'copilot-pull-request-reviewer', app: { slug: 'github-actions' }, status, conclusion });
const one = (checks) => ({ prs: [pr(1)], files: { 1: [added('entries/x/index.md'), added('entries/x/meta.yml')] }, checks: { [sha(1)]: checks }, env: { AUTOMERGE_NOW: '2026-12-08T12:00:00Z' } });

test("nothing merges while Copilot's review of the commit is still running", async () => {
  for (const status of ['queued', 'in_progress']) {
    const r = await run(one([ci('2026-12-08T10:00:00Z'), copilot(status)]));
    assert.equal(r.code, 0, r.stderr);
    assert.deepEqual(merges(r.calls), [], status);
    assert.match(r.stdout, /"awaiting-copilot":1/);
  }
});

test("a finished Copilot review lets the merge go ahead, whatever its conclusion", async () => {
  for (const conclusion of ['success', 'neutral', 'failure']) {
    const r = await run(one([ci('2026-12-08T11:59:00Z'), copilot('completed', conclusion)]));
    assert.deepEqual(merges(r.calls), ['/repos/o/r/pulls/1/merge'], conclusion);
  }
});

test('with no Copilot check, the bot waits 15 minutes after CI and then stops waiting', async () => {
  let r = await run(one([ci('2026-12-08T11:50:00Z')]));
  assert.deepEqual(merges(r.calls), [], 'ten minutes after CI: Copilot may not have started yet');
  r = await run(one([ci('2026-12-08T11:40:00Z')]));
  assert.deepEqual(merges(r.calls), ['/repos/o/r/pulls/1/merge'], 'twenty minutes after CI: it is not coming');
  r = await run({ ...one([ci('2026-12-08T11:59:00Z')]), env: { AUTOMERGE_NOW: '2026-12-08T12:00:00Z', COPILOT_GRACE_MINUTES: '0' } });
  assert.deepEqual(merges(r.calls), ['/repos/o/r/pulls/1/merge'], 'a grace of 0 turns the wait for a missing check off');
});

test("a maintainer's own pull request waits for Copilot too", async () => {
  const w = one([ci('2026-12-08T10:00:00Z'), copilot('in_progress')]);
  w.prs[0].author_association = 'OWNER';
  const r = await run(w);
  assert.deepEqual(merges(r.calls), []);
});

test("a running Copilot check is found however many other checks the commit has", async () => {
  const others = Array.from({ length: 150 }, (_, i) => ({ name: `other-${i}`, app: { slug: 'some-app' }, status: 'completed', conclusion: 'success', completed_at: '2026-12-08T09:00:00Z' }));
  const r = await run(one([...others, ci('2026-12-08T10:00:00Z'), copilot('in_progress')]));
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(merges(r.calls), []);
  // The fake pages its answers like GitHub does: a list of every check, 100 at a time, would
  // not include Copilot's here, so this fails if the lookup stops asking by name.
});
