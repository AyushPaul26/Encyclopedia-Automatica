// Runs scripts/automerge.mjs against a fake GitHub API and checks what it does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';

const SHA = 'a'.repeat(64);

async function run({ prs, files, env = {} }) {
  const calls = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const url = new URL(req.url, 'http://x');
      calls.push({ method: req.method, path: url.pathname, body: body ? JSON.parse(body) : null });
      const json = (code, data) => res.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
      const p = url.pathname;
      if (req.method === 'GET' && p === '/repos/o/r/pulls') return json(200, prs);
      if (req.method === 'GET' && /\/pulls\/\d+\/files$/.test(p)) return json(200, files);
      if (req.method === 'GET' && /\/pulls\/\d+$/.test(p)) return json(200, prs[0]);
      if (req.method === 'PUT' && /\/merge$/.test(p)) return json(200, { sha: 'merged' });
      return json(201, {});
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const api = `http://127.0.0.1:${server.address().port}`;
  const out = await new Promise((resolve) =>
    execFile(
      'node',
      ['scripts/automerge.mjs'],
      {
        env: {
          PATH: process.env.PATH,
          GITHUB_TOKEN: 't',
          GITHUB_REPOSITORY: 'o/r',
          GITHUB_API_URL: api,
          HEAD_SHA: SHA,
          WORKFLOW_PATH: '.github/workflows/ci.yml',
          ...env,
        },
      },
      (err, stdout, stderr) => resolve({ code: err?.code || 0, stdout, stderr }),
    ),
  );
  server.close();
  return { calls, ...out };
}

const pr = (extra = {}) => ({
  number: 7,
  draft: false,
  mergeable: true,
  user: { login: 'someone' },
  labels: [],
  head: { sha: SHA },
  base: { ref: 'main', repo: { default_branch: 'main' } },
  ...extra,
});
const added = (filename) => ({ filename, status: 'added' });

test('content-lane PR is merged at the checked commit, then deploy and issue bot are dispatched', async () => {
  const { calls, code } = await run({ prs: [pr()], files: [added('entries/dropout/meta.yml'), added('entries/dropout/index.md')] });
  assert.equal(code, 0);
  const merge = calls.find((c) => c.method === 'PUT');
  assert.ok(merge, 'merged');
  assert.equal(merge.body.sha, SHA);
  assert.equal(merge.body.merge_method, 'squash');
  const dispatched = calls.filter((c) => c.path.endsWith('/dispatches')).map((c) => c.path);
  assert.deepEqual(dispatched, ['/repos/o/r/actions/workflows/deploy.yml/dispatches', '/repos/o/r/actions/workflows/issues.yml/dispatches']);
});

test('engine-lane PR is labelled and commented, never merged', async () => {
  const { calls } = await run({
    prs: [pr()],
    files: [added('entries/dropout/index.md'), { filename: '.github/workflows/ci.yml', status: 'modified' }],
  });
  assert.ok(!calls.some((c) => c.method === 'PUT'));
  assert.ok(calls.some((c) => c.path === '/repos/o/r/issues/7/labels' && c.body.labels[0] === 'needs-review'));
  assert.ok(calls.some((c) => c.path === '/repos/o/r/issues/7/comments'));
});

test('editing an existing entry is not merged', async () => {
  const { calls } = await run({ prs: [pr()], files: [{ filename: 'entries/perceptron/index.md', status: 'modified' }] });
  assert.ok(!calls.some((c) => c.method === 'PUT'));
});

test('nothing happens when no open PR has the checked head commit', async () => {
  const { calls } = await run({ prs: [pr({ head: { sha: 'b'.repeat(64) } })], files: [added('entries/x/index.md')] });
  assert.ok(!calls.some((c) => c.method !== 'GET'));
});

test('runs of other workflows are ignored', async () => {
  const { calls } = await run({ prs: [pr()], files: [added('entries/x/index.md')], env: { WORKFLOW_PATH: '.github/workflows/evil.yml' } });
  assert.equal(calls.length, 0);
});

test('drafts and no-automerge PRs are skipped', async () => {
  for (const p of [pr({ draft: true }), pr({ labels: [{ name: 'no-automerge' }] })]) {
    const { calls } = await run({ prs: [p], files: [added('entries/x/index.md')] });
    assert.ok(!calls.some((c) => c.method !== 'GET'));
  }
});

test('a malformed head SHA is rejected', async () => {
  const { code, calls } = await run({ prs: [pr()], files: [], env: { HEAD_SHA: '$(touch pwned)' } });
  assert.notEqual(code, 0);
  assert.equal(calls.length, 0);
});

test('a huge engine-lane PR gets a short comment', async () => {
  const files = Array.from({ length: 500 }, (_, i) => ({ filename: `src/f${i}.js`, status: 'added' }));
  const { calls } = await run({ prs: [pr()], files });
  const comment = calls.find((c) => c.path === '/repos/o/r/issues/7/comments');
  assert.ok(comment.body.body.length < 3000, `${comment.body.body.length} chars`);
  assert.match(comment.body.body, /and \d+ more/);
});
