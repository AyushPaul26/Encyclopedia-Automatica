// Runs scripts/stale.mjs against a fake GitHub API and checks what it does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { linkedIssues } from '../scripts/lib/stale.mjs';

const BOT = { login: 'github-actions[bot]', type: 'Bot' };
function world() {
  return { issues: {}, comments: {}, prs: [], events: {}, reviews: {}, files: {}, calls: [] };
}
async function run(w, { now } = {}) {
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const p = req.url.split('?')[0];
      const q = new URLSearchParams(req.url.split('?')[1] || '');
      const data = body ? JSON.parse(body) : null;
      w.calls.push({ method: req.method, path: p, body: data });
      const json = (code, d) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(d));
      let m;
      if (req.method === 'GET' && p === '/repos/o/r/issues') {
        const label = q.get('labels');
        return json(200, Object.values(w.issues).filter((i) => i.state === 'open' && (!label || i.labels.some((l) => l.name === label))));
      }
      if (req.method === 'GET' && p === '/repos/o/r/pulls') return json(200, w.prs.filter((x) => x.state === 'open'));
      if ((m = /^\/repos\/o\/r\/issues\/(\d+)\/comments$/.exec(p))) {
        const n = m[1];
        w.comments[n] ||= [];
        if (req.method === 'GET') return json(200, w.comments[n]);
        w.comments[n].push({ user: BOT, body: data.body });
        return json(201, {});
      }
      if ((m = /^\/repos\/o\/r\/issues\/(\d+)\/labels(?:\/(.+))?$/.exec(p))) {
        const target = w.issues[m[1]] || w.prs.find((x) => x.number === Number(m[1]));
        if (req.method === 'POST') target.labels.push(...data.labels.map((name) => ({ name })));
        if (req.method === 'DELETE') target.labels = target.labels.filter((l) => l.name !== decodeURIComponent(m[2]));
        return json(200, {});
      }
      if ((m = /^\/repos\/o\/r\/issues\/(\d+)\/events$/.exec(p))) return json(200, w.events[m[1]] || []);
      if ((m = /^\/repos\/o\/r\/pulls\/(\d+)\/reviews$/.exec(p))) return json(200, w.reviews[m[1]] || []);
      if ((m = /^\/repos\/o\/r\/pulls\/(\d+)\/files$/.exec(p))) return json(200, w.files[m[1]] || []);
      if ((m = /^\/repos\/o\/r\/issues\/(\d+)\/assignees$/.exec(p))) return json(200, {});
      return json(404, {});
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const env = { PATH: process.env.PATH, GITHUB_TOKEN: 't', GITHUB_REPOSITORY: 'o/r', GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`, STALE_NOW: now };
  try {
    return await new Promise((resolve) => execFile('node', ['scripts/stale.mjs'], { env }, (err, stdout, stderr) => resolve({ code: err?.code || 0, stdout, stderr })));
  } finally {
    server.close();
  }
}
const said = (w, n) => (w.comments[n] || []).map((c) => c.body).join('\n');
const has = (x, name) => x.labels.some((l) => l.name === name);

test('issue numbers a pull request says it closes', () => {
  assert.deepEqual(linkedIssues('Closes #12 and fixes #7. See #3.'), [12, 7]);
  assert.deepEqual(linkedIssues(''), []);
});

test('pull requests left waiting are labelled stale after 72 hours, and never closed', async () => {
  const w = world();
  const pr = (n, extra) => ({ number: n, state: 'open', title: 't', body: '', user: { login: 'eve' }, author_association: 'CONTRIBUTOR', created_at: '2026-12-06T00:00:00Z', labels: [], head: { sha: 'aaa' }, ...extra });
  w.prs = [
    pr(20, {}), // changes requested, nothing since
    pr(21, { head: { sha: 'bbb' } }), // changes requested, then the branch moved
    pr(22, { labels: [{ name: 'needs-source' }] }), // the robot's requirement, unmet
    pr(23, { author_association: 'OWNER', labels: [{ name: 'needs-self-review' }] }), // a maintainer's: left alone
  ];
  const review = { id: 99, user: { login: 'sophie' }, author_association: 'OWNER', state: 'CHANGES_REQUESTED', submitted_at: '2026-12-07T10:00:00Z', commit_id: 'aaa' };
  w.reviews[20] = [review];
  w.reviews[21] = [review];
  w.events[22] = [{ event: 'labeled', label: { name: 'needs-source' }, created_at: '2026-12-07T10:00:00Z' }];
  w.events[23] = [{ event: 'labeled', label: { name: 'needs-self-review' }, created_at: '2026-12-01T10:00:00Z' }];

  // 48 hours on: nothing yet.
  let r = await run(w, { now: '2026-12-09T10:00:00.000Z' });
  assert.equal(r.code, 0, r.stderr);
  assert.ok(!has(w.prs[0], 'stale') && !has(w.prs[2], 'stale'));
  assert.equal(said(w, 20), '');

  // 73 hours on: labelled, told once, still open.
  await run(w, { now: '2026-12-10T11:00:00.000Z' });
  await run(w, { now: '2026-12-10T12:00:00.000Z' });
  assert.ok(has(w.prs[0], 'stale'));
  assert.match(said(w, 20), /waited 72 hours: the changes sophie requested/);
  assert.equal(said(w, 20).match(/waited 72 hours/g).length, 1, 'one comment');
  assert.ok(!has(w.prs[1], 'stale'), 'a branch that moved after the review counts as a response, whatever its commit dates');
  assert.ok(has(w.prs[2], 'stale'));
  assert.match(said(w, 22), /source for the correction is still missing/);
  assert.ok(!has(w.prs[3], 'stale'), "maintainers' pull requests are left alone");
  assert.ok(w.prs.every((p) => p.state === 'open'));
  assert.ok(!w.calls.some((c) => c.method === 'PATCH'), 'the bot never closes a pull request');

  // A label removed by hand doesn't bring a second notice.
  w.prs[0].labels = [];
  await run(w, { now: '2026-12-10T12:30:00.000Z' });
  assert.equal(said(w, 20).match(/waited 72 hours/g).length, 1, 'still one comment');
  assert.ok(has(w.prs[0], 'stale'));

  // The author pushes: the label comes off.
  w.prs[0].head = { sha: 'ccc' };
  await run(w, { now: '2026-12-10T14:00:00.000Z' });
  assert.ok(!has(w.prs[0], 'stale'));
});

test('a requirement that is now met is not a reason, and the overdue one is the one named', async () => {
  const w = world();
  const pr = (n, extra) => ({ number: n, state: 'open', title: 't', body: '', user: { login: 'eve' }, author_association: 'NONE', labels: [], head: { sha: 'aaa' }, ...extra });
  w.prs = [
    pr(30, { body: 'Closes #4\n\nSource: https://example.org/x', labels: [{ name: 'needs-source' }] }), // fixed, but the merge bot hasn't cleared the label
    pr(31, { labels: [{ name: 'needs-source' }, { name: 'needs-self-review' }] }),
  ];
  w.files = { 31: [{ filename: 'entries/x/index.md' }] };
  w.events[30] = [{ event: 'labeled', label: { name: 'needs-source' }, created_at: '2026-12-01T10:00:00Z' }];
  w.events[31] = [
    { event: 'labeled', label: { name: 'needs-self-review' }, created_at: '2026-12-01T10:00:00Z' },
    { event: 'labeled', label: { name: 'needs-source' }, created_at: '2026-12-07T09:00:00Z' },
  ];
  const r = await run(w, { now: '2026-12-07T10:00:00.000Z' });
  assert.equal(r.code, 0, r.stderr);
  assert.ok(!has(w.prs[0], 'stale'), 'the description already has the source');
  assert.ok(has(w.prs[1], 'stale'));
  assert.match(said(w, 31), /self-review .* is still missing/);
  assert.doesNotMatch(said(w, 31), /source for the correction/);
});

test('a missing AI disclosure never makes a pull request stale, and its retired label is removed', async () => {
  const w = world();
  w.prs = [{ number: 40, state: 'open', title: 't', body: '', user: { login: 'eve' }, author_association: 'NONE', labels: [{ name: 'needs-disclosure' }, { name: 'undisclosed' }], head: { sha: 'aaa' } }];
  w.events[40] = [{ event: 'labeled', label: { name: 'needs-disclosure' }, created_at: '2026-12-01T10:00:00Z' }];
  const r = await run(w, { now: '2026-12-07T10:00:00.000Z' });
  assert.equal(r.code, 0, r.stderr);
  assert.ok(!has(w.prs[0], 'stale') && !has(w.prs[0], 'needs-disclosure') && has(w.prs[0], 'undisclosed'));
  assert.equal(said(w, 40), '');
});

test('labels and assignments of the retired claim system are removed', async () => {
  const w = world();
  w.issues[1] = { number: 1, state: 'open', title: 'Write an entry: Topic', labels: [{ name: 'entry' }, { name: 'claimed' }], assignees: [{ login: 'ann' }, { login: 'sophie' }] };
  w.comments[1] = [{ user: BOT, body: '<!-- claim:ann:2026-12-07T10:00:00.000Z -->claimed' }, { user: { login: 'mallory' }, body: '<!-- claim:sophie:2026-12-07T10:00:00.000Z -->' }];
  w.prs = [{ number: 30, state: 'open', title: 't', body: '', user: { login: 'eve' }, author_association: 'NONE', labels: [{ name: 'competing-pr' }] }];
  const r = await run(w, { now: '2026-12-08T10:00:00.000Z' });
  assert.equal(r.code, 0, r.stderr);
  assert.ok(!has(w.issues[1], 'claimed') && has(w.issues[1], 'entry'));
  assert.ok(!has(w.prs[0], 'competing-pr'));
  const un = w.calls.find((c) => c.method === 'DELETE' && c.path === '/repos/o/r/issues/1/assignees');
  assert.deepEqual(un.body, { assignees: ['ann'] }, 'only the claimant the bot assigned; an assignment made by hand stays');
});
