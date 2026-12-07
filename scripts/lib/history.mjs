// Read an entry's history from git: commits, per-line blame, and per-commit diffs.
//
// Everything returned here is untrusted text (author names, commit messages, file
// contents written by strangers). Callers must HTML-escape all of it.

import { execFileSync } from 'node:child_process';

const MAX_DIFF_LINES = 2000;

function git(args, cwd) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
}

/** Is `cwd` inside a git work tree with history available? */
export function hasGit(cwd) {
  return git(['rev-parse', '--is-inside-work-tree'], cwd)?.trim() === 'true';
}

/** GitHub login from a noreply address like 12345+octocat@users.noreply.github.com. */
export function loginFromEmail(email) {
  const m = /^(?:\d+\+)?([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))@users\.noreply\.github\.com$/.exec(email || '');
  return m ? m[1] : null;
}

/** PR number from a squash-merge subject such as "… (#42)". */
export function prNumber(subject) {
  return Number(/\(#(\d+)\)\s*$/.exec(subject || '')?.[1]) || null;
}

/**
 * Commits that touched entries/<slug>/, newest first.
 * Each: { sha, short, author, email, login, date, subject, pr, files: [{ path, added, deleted }], added, deleted }
 */
export function entryCommits(slug, cwd) {
  const out = git(['log', '--no-merges', '--format=@@%H%x1f%an%x1f%ae%x1f%aI%x1f%s', '--numstat', '--', `entries/${slug}/`], cwd);
  if (!out) return [];
  const commits = [];
  let cur = null;
  for (const line of out.split('\n')) {
    if (line.startsWith('@@')) {
      const [sha, author, email, date, subject] = line.slice(2).split('\x1f');
      cur = { sha, short: sha.slice(0, 7), author, email, login: loginFromEmail(email), date, subject, pr: prNumber(subject), files: [], added: 0, deleted: 0 };
      commits.push(cur);
    } else if (cur && line.trim()) {
      const [a, d, path] = line.split('\t');
      const added = a === '-' ? 0 : Number(a);
      const deleted = d === '-' ? 0 : Number(d);
      cur.files.push({ path, added, deleted, binary: a === '-' });
      cur.added += added;
      cur.deleted += deleted;
    }
  }
  return commits;
}

/**
 * Line-by-line attribution for one file.
 * Returns { lines: [{ n, sha, text }], commits: Map<sha, { short, author, email, login, time, summary, pr }> }
 */
export function blame(path, cwd) {
  const out = git(['blame', '--line-porcelain', '--', path], cwd);
  if (!out) return null;
  const lines = [];
  const commits = new Map();
  let sha = null;
  let info = {};
  for (const raw of out.split('\n')) {
    if (/^[0-9a-f]{40,64} \d+ \d+/.test(raw)) {
      sha = raw.split(' ')[0];
      info = commits.get(sha) || { short: sha.slice(0, 7) };
      continue;
    }
    if (raw.startsWith('\t')) {
      lines.push({ n: lines.length + 1, sha, text: raw.slice(1) });
      if (!commits.has(sha)) {
        info.login = loginFromEmail(info.email);
        info.pr = prNumber(info.summary);
        commits.set(sha, info);
      }
      continue;
    }
    const sp = raw.indexOf(' ');
    const key = raw.slice(0, sp);
    const val = raw.slice(sp + 1);
    if (key === 'author') info.author = val;
    else if (key === 'author-mail') info.email = val.replace(/^<|>$/g, '');
    else if (key === 'author-time') info.time = Number(val);
    else if (key === 'summary') info.summary = val;
  }
  return { lines, commits };
}

/**
 * The changes one commit made inside entries/<slug>/, as parsed unified diff.
 * Returns [{ path, status, hunks: [{ header, lines: [{ kind: ' '|'+'|'-', old, new, text }] }] }], truncated flag.
 */
export function commitDiff(sha, slug, cwd) {
  const out = git(['show', '--format=', '--no-color', '--no-ext-diff', '--unified=3', '--no-renames', sha, '--', `entries/${slug}/`], cwd);
  if (out === null) return { files: [], truncated: false };
  const files = [];
  let file = null, hunk = null, oldN = 0, newN = 0, count = 0, truncated = false;
  for (const line of out.split('\n')) {
    if (line.startsWith('diff --git ')) {
      const path = /^diff --git a\/(.+) b\/(.+)$/.exec(line)?.[2] || line.slice(11);
      file = { path, status: 'modified', hunks: [], binary: false };
      files.push(file);
      hunk = null;
      continue;
    }
    if (!file) continue;
    if (line.startsWith('new file mode')) file.status = 'added';
    else if (line.startsWith('deleted file mode')) file.status = 'deleted';
    else if (line.startsWith('Binary files')) file.binary = true;
    else if (line.startsWith('@@')) {
      const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/.exec(line);
      oldN = Number(m?.[1] || 0);
      newN = Number(m?.[2] || 0);
      hunk = { header: line, lines: [] };
      file.hunks.push(hunk);
    } else if (hunk && /^[ +-]/.test(line) && !line.startsWith('+++') && !line.startsWith('---')) {
      if (++count > MAX_DIFF_LINES) {
        truncated = true;
        break;
      }
      const kind = line[0];
      hunk.lines.push({ kind, old: kind === '+' ? null : oldN, new: kind === '-' ? null : newN, text: line.slice(1) });
      if (kind !== '+') oldN++;
      if (kind !== '-') newN++;
    }
  }
  return { files, truncated };
}

/** Text files in an entry that are worth blaming. */
export function blameableFiles(fileNames) {
  const order = (f) => (f === 'index.md' ? 0 : f === 'meta.yml' ? 1 : f === 'demo.js' ? 2 : 3);
  return fileNames.filter((f) => /\.(md|yml|js)$/.test(f)).sort((a, b) => order(a) - order(b) || a.localeCompare(b));
}
