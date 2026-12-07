// Runs scripts/automerge.mjs against a fake GitHub API and checks what it does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';

const sha = (n) => String(n).padStart(2, '0').repeat(32);

/**
 * prs: list of PR objects; files: { [number]: files }; checks: { [sha]: check_runs }
 */
async function run({ prs, files = {}, checks = {}, env = {} }) {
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
      if (req.method === 'GET' && (m = /\/pulls\/(\d+)$/.exec(p))) return json(200, prs.find((x) => x.number === Number(m[1])));
      if (req.method === 'GET' && (m = /\/commits\/([0-9a-f]+)\/check-runs$/.exec(p))) return json(200, { check_runs: checks[m[1]] || [] });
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
  labels: [],
  head: { sha: sha(n) },
  base: { ref: 'main', repo: { default_branch: 'main' } },
  ...extra,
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
