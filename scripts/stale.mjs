// The stale bot: labels pull requests that have waited 72 hours for something only their
// author can do. It never closes a pull request; a maintainer does that by hand.
//
// A pull request (not a maintainer's) is stale when either:
// - a maintainer requested changes and no commit has been pushed in the 72 hours since, or
// - it has carried `needs-disclosure`, `needs-self-review` or `needs-source` (the robot's requirements)
//   for 72 hours.
// It gets the `stale` label and one comment. The label comes off as soon as the reason is gone.
//
// It also removes the labels of the retired claim system (`claimed` on issues,
// `competing-pr` on pull requests), so nothing reads as taken.
//
// Security: runs from main (schedule and workflow_dispatch always use the default branch),
// runs no PR code, and only reads reviews and labels as data. No dependencies.
//
// Inputs (environment): GITHUB_TOKEN, GITHUB_REPOSITORY, STALE_NOW (tests), DRY_RUN=1.

import { client } from './lib/github.mjs';
import { MAINTAINERS, STALE_HOURS, STALE_LABEL, WAITING_LABELS, hoursBetween } from './lib/stale.mjs';

const gh = client();
const now = () => process.env.STALE_NOW || new Date().toISOString();
const DRY = process.env.DRY_RUN === '1';
const log = (...a) => console.log(...a);
const isBot = (u) => !u || u.type === 'Bot' || /\[bot\]$/.test(u.login);
const fmt = (iso) => new Date(iso).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';

async function call(method, path, body) {
  if (DRY && method !== 'GET') {
    log(`[dry run] ${method} ${path}${body ? ` ${JSON.stringify(body).slice(0, 160)}` : ''}`);
    return { ok: true, data: {} };
  }
  const res = await gh.request(method, path, body);
  if (!res.ok && method !== 'GET' && res.status !== 404 && res.status !== 422) throw new Error(`${method} ${path}: ${res.status}`);
  return res;
}
const comment = (n, body) => call('POST', `/repos/{repo}/issues/${n}/comments`, { body });
const addLabel = (n, name) => call('POST', `/repos/{repo}/issues/${n}/labels`, { labels: [name] });
const removeLabel = (n, name) => call('DELETE', `/repos/{repo}/issues/${n}/labels/${encodeURIComponent(name)}`);

/** Why this pull request is stale, or null. */
async function staleReason(pr, labels) {
  const n = pr.number;
  // a) The robot's requirements, left unmet.
  const waiting = WAITING_LABELS.filter((l) => labels.has(l));
  if (waiting.length) {
    const events = await gh.paginate(`/repos/{repo}/issues/${n}/events`, 1000);
    const since = waiting.map((l) => events.filter((e) => e.event === 'labeled' && e.label?.name === l).map((e) => e.created_at).sort().at(-1)).filter(Boolean).sort()[0];
    if (since && hoursBetween(since, now()) >= STALE_HOURS) {
      if (waiting.includes('needs-disclosure')) return 'the AI disclosure is still missing from its description';
      if (waiting.includes('needs-source')) return 'the source for the correction is still missing from its description';
      return "the self-review (the grading skill's report) is still missing from its description";
    }
  }
  // b) A maintainer's requested changes, with no commit since.
  const reviews = await gh.paginate(`/repos/{repo}/pulls/${n}/reviews`, 1000);
  const latest = new Map();
  for (const r of reviews) {
    if (!r.user || !MAINTAINERS.has(r.author_association) || r.user.login === pr.user?.login) continue;
    if (['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'].includes(r.state)) latest.set(r.user.login, r);
  }
  const asked = [...latest.values()].filter((r) => r.state === 'CHANGES_REQUESTED').sort((a, b) => a.submitted_at.localeCompare(b.submitted_at)).at(-1);
  if (!asked) return null;
  const commits = await gh.paginate(`/repos/{repo}/pulls/${n}/commits`, 250);
  const lastCommit = commits.map((c) => c.commit?.committer?.date || c.commit?.author?.date).filter(Boolean).sort().at(-1);
  if (lastCommit && lastCommit > asked.submitted_at) return null;
  if (hoursBetween(asked.submitted_at, now()) < STALE_HOURS) return null;
  return `the changes ${asked.user.login} requested on ${fmt(asked.submitted_at)} haven't been addressed (no commits since)`;
}

async function sweep() {
  const openPRs = await gh.paginate('/repos/{repo}/pulls?state=open&sort=updated&direction=desc', 1000);
  for (const pr of openPRs) {
    const n = pr.number;
    const labels = new Set((pr.labels || []).map((l) => l.name));
    if (labels.has('competing-pr')) await removeLabel(n, 'competing-pr'); // retired with the claim system
    if (MAINTAINERS.has(pr.author_association) || isBot(pr.user)) continue;
    const reason = await staleReason(pr, labels);
    if (reason && !labels.has(STALE_LABEL)) {
      await addLabel(n, STALE_LABEL);
      await comment(n, `🤖 This pull request has waited ${STALE_HOURS} hours: ${reason}. It stays open, and the \`${STALE_LABEL}\` label comes off as soon as that is done. If you've moved on, closing it yourself is a kindness to the next reader.`);
      log(`#${n}: labelled stale (${reason})`);
    } else if (!reason && labels.has(STALE_LABEL)) {
      await removeLabel(n, STALE_LABEL);
      log(`#${n}: no longer stale`);
    }
  }

  // Issues still carrying the retired `claimed` label are free for anyone.
  const claimed = (await gh.paginate('/repos/{repo}/issues?state=open&labels=claimed', 1000)).filter((i) => !i.pull_request);
  for (const issue of claimed) {
    await removeLabel(issue.number, 'claimed');
    log(`#${issue.number}: removed the retired claimed label`);
  }
}

sweep().catch((e) => {
  console.error(e);
  process.exit(1);
});
