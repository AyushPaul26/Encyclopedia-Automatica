import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { blame, blameableFiles, commitDiff, entryCommits, loginFromEmail, prNumber } from '../scripts/lib/history.mjs';

test('GitHub login from no-reply addresses only', () => {
  assert.equal(loginFromEmail('12345+octo-cat@users.noreply.github.com'), 'octo-cat');
  assert.equal(loginFromEmail('octocat@users.noreply.github.com'), 'octocat');
  assert.equal(loginFromEmail('someone@example.com'), null);
  assert.equal(loginFromEmail('1+<script>@users.noreply.github.com'), null);
  assert.equal(loginFromEmail(undefined), null);
});

test('PR number from squash subjects', () => {
  assert.equal(prNumber('entries/softmax: index.md (#42)'), 42);
  assert.equal(prNumber('No PR here'), null);
  assert.equal(prNumber('(#3) at the start'), null);
});

test('blameable files are ordered index, meta, demo, then the rest', () => {
  assert.deepEqual(blameableFiles(['figure.png', 'index.fr.md', 'demo.js', 'meta.yml', 'index.md']), ['index.md', 'meta.yml', 'demo.js', 'index.fr.md']);
});

test('commits, blame and diffs are read from a real repository', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ea-history-'));
  const git = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'pipe' });
  git('init', '-q');
  const commit = (name, email, msg) => git('-c', `user.name=${name}`, '-c', `user.email=${email}`, 'commit', '-q', '-am', msg);
  mkdirSync(join(dir, 'entries/foo'), { recursive: true });
  writeFileSync(join(dir, 'entries/foo/index.md'), 'line one\nline two\nline three\n');
  git('add', '-A');
  commit('Alice', '1+alice@users.noreply.github.com', 'entries/foo: index.md (#1)');
  writeFileSync(join(dir, 'entries/foo/index.md'), 'line one\nline 2 <b>bold</b>\nline three\n');
  commit('<img src=x onerror=alert(1)>', 'evil@example.com', 'Edit <script>alert(1)</script> (#2)');

  const commits = entryCommits('foo', dir);
  assert.equal(commits.length, 2);
  assert.equal(commits[0].pr, 2);
  assert.ok(!commits[0].author.includes('<'), 'git strips angle brackets from author names');
  assert.match(commits[0].subject, /<script>/, 'commit messages come back raw; the build must escape them');
  assert.equal(commits[1].login, 'alice');
  assert.deepEqual([commits[0].added, commits[0].deleted], [1, 1]);

  const b = blame('entries/foo/index.md', dir);
  assert.equal(b.lines.length, 3);
  assert.equal(b.commits.get(b.lines[0].sha).author, 'Alice');
  assert.equal(b.commits.get(b.lines[1].sha).pr, 2);
  assert.equal(b.lines[1].text, 'line 2 <b>bold</b>');

  const d = commitDiff(commits[0].sha, 'foo', dir);
  const lines = d.files[0].hunks.flatMap((h) => h.lines);
  assert.deepEqual(lines.filter((l) => l.kind !== ' ').map((l) => [l.kind, l.text]), [['-', 'line two'], ['+', 'line 2 <b>bold</b>']]);
  assert.equal(d.files[0].status, 'modified');
});
