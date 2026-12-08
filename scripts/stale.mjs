// The stale bot: labels pull requests that have waited 72 hours for something only their
// author can do. It never closes a pull request; a maintainer does that by hand.
//
// A pull request (not a maintainer's) is stale when either:
// - a maintainer requested changes and the branch hasn't changed in the 72 hours since, or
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
import { MAINTAINERS, STALE_HOURS, STALE_LABEL, WAITING_LABELS, hasSourceLine, hoursBetween } from './lib/stale.mjs';
import { parseDisclosure } from './lib/disclosure.mjs';
import { checkSelfReview } from './lib/selfreview.mjs';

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

const WAITING = {
  'needs-disclosure': {
    why: 'the AI disclosure is still missing from its description',
    met: async (pr) => parseDisclosure(pr.body, { requirePrompt: true }).ok,
  },
  'needs-self-review': {
    why: "the self-review (the grading skill's report) is still missing from its description",
    met: async (pr) => {
      const files = await gh.paginate(`/repos/{repo}/pulls/${pr.number}/files`, 3000);
      return checkSelfReview(pr.body, files.map((f) => f.filename)).ok;
    },
  },
  'needs-source': {
    why: 'the source for the correction is still missing from its description',
    met: async (pr) => hasSourceLine(pr.body),
  },
};

/**
 * Why this pull request is stale, or null: { key, why }. `key` names the waiting episode,
 * so its notice is posted once.
 */
async function staleReason(pr, labels) {
  const n = pr.number;
  // a) One of the robot's requirements, unmet for 72 hours. The merge bot removes these labels
  //    only when it gets that far (it stops earlier on a red CI or a conflict), so the
  //    description is checked again here: a requirement that is now met is not a reason.
  const waiting = WAITING_LABELS.filter((l) => labels.has(l) && WAITING[l]);
  if (waiting.length) {
    const events = await gh.paginate(`/repos/{repo}/issues/${n}/events`, 1000);
    for (const label of waiting) {
      const since = events.filter((e) => e.event === 'labeled' && e.label?.name === label).map((e) => e.created_at).sort().at(-1);
      if (!since || hoursBetween(since, now()) < STALE_HOURS) continue;
      if (await WAITING[label].met(pr)) continue;
      return { key: `${label}:${since}`, why: WAITING[label].why };
    }
  }
  // b) A maintainer's requested changes, with the same head commit as when they were requested.
  //    Commit dates say when a commit was made, not when it was pushed, so they aren't used.
  const reviews = await gh.paginate(`/repos/{repo}/pulls/${n}/reviews`, 1000);
  const latest = new Map();
  for (const r of reviews) {
    if (!r.user || !MAINTAINERS.has(r.author_association) || r.user.login === pr.user?.login) continue;
    if (['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'].includes(r.state)) latest.set(r.user.login, r);
  }
  const asked = [...latest.values()].filter((r) => r.state === 'CHANGES_REQUESTED').sort((a, b) => a.submitted_at.localeCompare(b.submitted_at)).at(-1);
  if (!asked) return null;
  if (asked.commit_id && pr.head?.sha && asked.commit_id !== pr.head.sha) return null; // the head moved: that's a response
  if (hoursBetween(asked.submitted_at, now()) < STALE_HOURS) return null;
  return { key: `review:${asked.id}`, why: `the changes ${asked.user.login} requested on ${fmt(asked.submitted_at)} haven't been addressed (the branch hasn't changed since)` };
}

const noticeMark = (key) => `<!-- stale-notice:${key} -->`;

async function sweep() {
  const openPRs = await gh.paginate('/repos/{repo}/pulls?state=open&sort=updated&direction=desc', 1000);
  for (const pr of openPRs) {
    const n = pr.number;
    const labels = new Set((pr.labels || []).map((l) => l.name));
    if (labels.has('competing-pr')) await removeLabel(n, 'competing-pr'); // retired with the claim system
    if (MAINTAINERS.has(pr.author_association) || isBot(pr.user)) continue;
    const reason = await staleReason(pr, labels);
    if (reason) {
      // The notice carries a marker for this waiting episode, so it is posted once even if
      // the label and the comment get out of step (one write failing, or a label removed by hand).
      const comments = await gh.paginate(`/repos/{repo}/issues/${n}/comments`, 1000);
      if (!comments.some((c) => (c.body || '').includes(noticeMark(reason.key)))) {
        await comment(n, `${noticeMark(reason.key)}🤖 This pull request has waited ${STALE_HOURS} hours: ${reason.why}. It stays open, and the \`${STALE_LABEL}\` label comes off as soon as that is done. If you've moved on, closing it yourself is a kindness to the next reader.`);
        log(`#${n}: stale notice posted (${reason.why})`);
      }
      if (!labels.has(STALE_LABEL)) await addLabel(n, STALE_LABEL);
    } else if (labels.has(STALE_LABEL)) {
      await removeLabel(n, STALE_LABEL);
      log(`#${n}: no longer stale`);
    }
  }

  // Issues still carrying the retired `claimed` label are free for anyone. The claim bot also
  // assigned the claimant where GitHub let it; that assignment goes too, so the issue doesn't
  // read as taken. Assignments made by hand (no claim marker for that login) are kept.
  const claimed = (await gh.paginate('/repos/{repo}/issues?state=open&labels=claimed', 1000)).filter((i) => !i.pull_request);
  for (const issue of claimed) {
    const comments = await gh.paginate(`/repos/{repo}/issues/${issue.number}/comments`, 1000);
    const claimants = new Set();
    for (const c of comments) {
      if (!c.user || !/\[bot\]$/.test(c.user.login)) continue;
      for (const m of String(c.body || '').matchAll(/<!-- claim:([\w-]+):[0-9TZ:.-]+ -->/g)) claimants.add(m[1].toLowerCase());
    }
    const assigned = (issue.assignees || []).map((a) => a.login).filter((login) => claimants.has(login.toLowerCase()));
    if (assigned.length) await call('DELETE', `/repos/{repo}/issues/${issue.number}/assignees`, { assignees: assigned });
    await removeLabel(issue.number, 'claimed');
    log(`#${issue.number}: removed the retired claimed label${assigned.length ? ` and unassigned ${assigned.join(', ')}` : ''}`);
  }
}

sweep().catch((e) => {
  console.error(e);
  process.exit(1);
});
