// Merge open content-lane pull requests whose CI passed and that Copilot's review passed.
// When several pull requests attempt the same thing, the best-reviewed one is merged.
//
// Runs from .github/workflows/automerge.yml with write access: after each CI run,
// every 15 minutes, and on demand. Each run sweeps ALL open PRs rather than only the
// one that triggered it, because GitHub cancels queued runs in a concurrency group
// during bursts; a sweep makes any cancelled run harmless.
//
// It runs the code on main (never a PR's code), installs nothing, decides the lane
// from the GitHub API's list of changed files, and merges only the exact commit
// whose `check` job passed.
//
// The signal to merge a content-lane PR is Copilot's review of that exact commit (see
// scripts/lib/copilot.mjs): "Approval recommended", or "Changes recommended" with nothing
// above a low-severity note. No maintainer approval is needed. Anything else, including a
// missing or unreadable review, means no merge. A maintainer's "changes requested" still
// blocks. The fix lane, which edits published text, still needs a maintainer's approval.
//
// Every PR is asked for the AI disclosure from the PR template (which AI tools, and how much
// a person supervised them); see scripts/lib/disclosure.mjs. It is asked for, not enforced:
// a PR without it gets the `undisclosed` label and one comment, and goes on like any other.
// The label comes off when the description has the disclosure.
//
// It must also carry a self-review: the grade-article and/or grade-demo report for what it
// adds (scripts/lib/selfreview.mjs). Missing or inconsistent ones get `needs-self-review`.
//
// Best of several: outside pull requests that add the same thing (the same entry, or the same
// demo or translation of an entry) are collected for COLLECT_HOURS after the first one was
// opened. Then, among those that passed, the one a maintainer's approving review graded
// highest is merged; without a grade, the one Copilot left the fewest notes on; then the
// earliest. The others are labelled `not-selected`. Nothing is closed.
// Maintainers' own pull requests don't wait and don't compete. See scripts/lib/selection.mjs.
//
// The fix lane: a small edit to an entry's text (index.md or a translation) is also merged
// automatically, when its description says "Closes #N" for an open issue labelled
// `entry-bug` and `confirmed` about that entry, and gives a source for the correction. It
// needs an approval, but no self-review. Several fixes
// for one bug are collected like attempts at an entry; the earliest approved one is merged.
//
// Inputs (environment): GITHUB_TOKEN, GITHUB_REPOSITORY, SITE_URL (optional), MAX_MERGES (optional),
// COLLECT_HOURS (optional, default 24), COPILOT_GRACE_MINUTES (optional, default 15),
// AUTOMERGE_NOW (tests)
//
// Waiting for Copilot: its review shows up as a check run on the commit, and nothing is
// assessed while that check is still running. If no such check has appeared
// COPILOT_GRACE_MINUTES after CI finished (Copilot off, out of quota, or not run for this
// pull request), the bot stops waiting: a fix-lane PR then goes by its maintainer approval,
// and a content-lane PR is labelled `copilot-missing` and not merged.

import { classifyFix, classifyPR, FIX_MAX_CHANGES } from './lib/rules.mjs';
import { hasSourceLine, linkedIssues } from './lib/stale.mjs';
import { client } from './lib/github.mjs';
import { parseDisclosure, DISCLOSURE_TEMPLATE } from './lib/disclosure.mjs';
import { checkSelfReview, RUBRICS } from './lib/selfreview.mjs';
import { copilotVerdict } from './lib/copilot.mjs';
import { COLLECT_HOURS, groupKey, pickWinner, reviewScore, windowEnd } from './lib/selection.mjs';

const gh = client();
const [OWNER, NAME] = gh.repo.split('/');
const SITE_URL = (process.env.SITE_URL || `https://${OWNER.toLowerCase()}.github.io/${NAME}/`).replace(/\/?$/, '/');
const MAX_MERGES = Number(process.env.MAX_MERGES || 25);
const SKIP_LABELS = new Set(['no-automerge', 'needs-review', 'not-selected']);
const HOURS = process.env.COLLECT_HOURS === undefined || process.env.COLLECT_HOURS === '' ? COLLECT_HOURS : Number(process.env.COLLECT_HOURS);
const now = () => new Date(process.env.AUTOMERGE_NOW || Date.now());
const COPILOT_CHECK = 'copilot-pull-request-reviewer';
const COPILOT_GRACE_MINUTES = process.env.COPILOT_GRACE_MINUTES === undefined || process.env.COPILOT_GRACE_MINUTES === '' ? 15 : Number(process.env.COPILOT_GRACE_MINUTES);
const fmt = (d) => d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
const log = (...a) => console.log(...a);
const clean = (s) => String(s).replace(/[\r\n]/g, ' ').slice(0, 300);
const comment = (n, body) => gh.request('POST', `/repos/{repo}/issues/${n}/comments`, { body });
const addLabel = (n, name) => gh.request('POST', `/repos/{repo}/issues/${n}/labels`, { labels: [name] });
const removeLabel = (n, name) => gh.request('DELETE', `/repos/{repo}/issues/${n}/labels/${encodeURIComponent(name)}`);

/** Did the `check` job from GitHub Actions pass on exactly this commit? */
async function ciPassed(sha) {
  const res = await gh.request('GET', `/repos/{repo}/commits/${sha}/check-runs?check_name=check&filter=latest&per_page=20`);
  if (!res.ok) return false;
  const runs = (res.data.check_runs || []).filter((r) => r.app?.slug === 'github-actions');
  return runs.length > 0 && runs.every((r) => r.status === 'completed' && r.conclusion === 'success');
}

/**
 * Is Copilot's review of exactly this commit still to come? True while its check run is
 * queued or in progress, and, when there is no such check yet, until COPILOT_GRACE_MINUTES
 * after CI finished. A check that never appears stops being waited for.
 */
async function copilotPending(sha) {
  // Each lookup asks for one check by name, so neither depends on how many other checks a
  // commit has (a list of all of them would be paged).
  const named = async (name) => {
    const res = await gh.request('GET', `/repos/{repo}/commits/${sha}/check-runs?check_name=${encodeURIComponent(name)}&filter=latest&per_page=100`);
    return res.ok ? (res.data.check_runs || []).filter((r) => r.name === name) : null;
  };
  const copilot = await named(COPILOT_CHECK);
  if (copilot === null) return true; // can't tell: wait for the next run rather than merge unreviewed
  if (copilot.length) return copilot.some((r) => r.status !== 'completed');
  const ci = await named('check');
  if (ci === null) return true;
  const ciDone = ci.filter((r) => r.app?.slug === 'github-actions').map((r) => r.completed_at).filter(Boolean).sort().at(-1);
  if (!ciDone) return false; // no time to measure from
  return (now() - new Date(ciDone)) / 60000 < COPILOT_GRACE_MINUTES;
}

// People with write access to the repository. Their reviews count, and their own PRs need no
// approval: they could merge them by hand, and GitHub won't let anyone approve their own PR.
const MAINTAINERS = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

/**
 * What maintainers have said about this pull request. Each reviewer's latest APPROVED /
 * CHANGES_REQUESTED / DISMISSED review counts; plain comments don't change it. An approval
 * of an older commit doesn't count, so pushing new commits after an approval needs a new one.
 * Returns { changesRequested, approved, body }: body is the text of the approving review,
 * where the grade is.
 */
function maintainerSays(pr, reviews) {
  const latest = new Map();
  for (const r of reviews) {
    if (!r.user || r.user.login === pr.user?.login) continue;
    if (!MAINTAINERS.has(r.author_association)) continue;
    if (!['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'].includes(r.state)) continue;
    latest.set(r.user.login, r); // the API lists reviews oldest first
  }
  const states = [...latest.values()];
  const changesRequested = states.some((r) => r.state === 'CHANGES_REQUESTED');
  const yes = states.filter((r) => r.state === 'APPROVED' && r.commit_id === pr.head.sha);
  return { changesRequested, approved: !changesRequested && yes.length > 0, body: yes.map((r) => r.body || '').join('\n\n') };
}

/**
 * Check one pull request. Returns a status string when it can't be merged yet, or
 * { candidate } when everything but approval and selection is in order.
 */
async function assess(pr) {
  const n = pr.number;
  const labels = new Set(pr.labels.map((l) => l.name));
  if (pr.draft || pr.base.ref !== pr.base.repo.default_branch) return 'skipped';
  if ([...labels].some((l) => SKIP_LABELS.has(l))) return 'skipped';

  // The AI disclosure is asked for, never enforced: without it the pull request is labelled
  // `undisclosed`, asked once, and carries on. This comes before every reason to wait (CI,
  // lane, conflicts), so the label is right on pull requests a person merges by hand too.
  if (labels.has('needs-disclosure')) await removeLabel(n, 'needs-disclosure'); // retired: it used to block
  const disclosure = parseDisclosure(pr.body);
  if (!disclosure.ok && !labels.has('undisclosed')) {
    await addLabel(n, 'undisclosed');
    await comment(
      n,
      `🤖 Thanks! One optional request: this project studies how contributions get made, so it would help to know **how much a person supervised this work** and **which AI tools were used**, if any. ` +
        `If you're willing, add this block to the pull request description, with one box ticked:\n\n` +
        '```markdown\n' + DISCLOSURE_TEMPLATE + '\n```' +
        `\n\nThis doesn't hold anything up: the pull request is reviewed and merged the same way with or without it, and AI-written contributions are welcome. ` +
        `Until then it carries the \`undisclosed\` label, which comes off when the description has the block. See [CONTRIBUTING.md](https://github.com/${gh.repo}/blob/main/CONTRIBUTING.md#ai-disclosure).`,
    );
  }
  if (disclosure.ok && labels.has('undisclosed')) await removeLabel(n, 'undisclosed');

  if (!(await ciPassed(pr.head.sha))) return 'waiting';
  if (await copilotPending(pr.head.sha)) return 'awaiting-copilot';

  const files = await gh.paginate(`/repos/{repo}/pulls/${n}/files`, 3000);
  let lane = classifyPR(files.map((f) => ({ filename: f.filename, status: f.status })));
  let fixShape = null;
  if (lane.lane !== 'content') {
    fixShape = classifyFix(files.map((f) => ({ filename: f.filename, status: f.status, changes: f.changes })));
    const bug = fixShape ? await confirmedBug(pr, fixShape.slug) : null;
    if (bug) lane = { lane: 'fix', slug: fixShape.slug, bug };
  }

  if (lane.lane === 'engine') {
    log(`#${n}: engine lane`);
    await addLabel(n, 'needs-review');
    await comment(
      n,
      `🤖 Thanks! This pull request can't be merged automatically, so it will wait for a human maintainer.\n\n` +
        lane.reasons.slice(0, 15).map((r) => `- ${clean(r)}`).join('\n') +
        (lane.reasons.length > 15 ? `\n- …and ${lane.reasons.length - 15} more.` : '') +
        (fixShape
          ? `\n\nA small edit like this one is merged automatically only when it **fixes a confirmed bug**: the description must say \`Closes #N\` for an open issue labelled \`entry-bug\` and \`confirmed\` whose title starts with \`[bug] ${fixShape.slug}:\`. Report the error with the bug form first if there is no such issue yet. `
          : `\n\nAutomatic merges only **add new files to a single \`entries/<slug>/\` folder**, or make a small fix (up to ${FIX_MAX_CHANGES} changed lines) to an entry's text for a confirmed bug. `) +
        `If you meant to add an entry, a demo or a translation, see [CONTRIBUTING.md](https://github.com/${gh.repo}/blob/main/CONTRIBUTING.md).`,
    );
    return 'engine';
  }

  // Wait for GitHub to compute mergeability.
  let state = pr;
  for (let i = 0; i < 6 && (state.mergeable === null || state.mergeable === undefined); i++) {
    await new Promise((r) => setTimeout(r, 3000));
    state = (await gh.request('GET', `/repos/{repo}/pulls/${n}`)).data;
  }
  if (state.head.sha !== pr.head.sha) return 'waiting'; // updated meanwhile; the next run handles it
  if (state.mergeable === false) {
    if (!labels.has('merge-conflict')) {
      await addLabel(n, 'merge-conflict');
      await comment(
        n,
        lane.lane === 'fix'
          ? `🤖 This pull request conflicts with \`main\`, most likely because another change to \`entries/${lane.slug}/\` was merged first. Update your branch if the bug is still there.`
          : `🤖 This pull request conflicts with \`main\`, most likely because \`entries/${lane.slug}/\` already has a file with the same name. Pick another entry from the [wanted list](${SITE_URL}wanted/) or add something it is missing.`,
      );
    }
    return 'conflict';
  }
  if (labels.has('merge-conflict')) await removeLabel(n, 'merge-conflict');

  // A fix states where the correct version comes from.
  if (lane.lane === 'fix') {
    if (!hasSourceLine(pr.body)) {
      if (!labels.has('needs-source')) {
        await addLabel(n, 'needs-source');
        await comment(
          n,
          `🤖 Thanks for the fix! Before it can be merged, the description needs the **source** for the corrected version: a line that starts with \`Source:\` and has an \`https://\` link to a reliable work that states it. Editing the description is enough: the next check picks up the change. The pull request stays open in the meantime.`,
        );
      }
      return 'needs-source';
    }
    if (labels.has('needs-source')) await removeLabel(n, 'needs-source');
  }

  const review = lane.lane === 'fix' ? { ok: true } : checkSelfReview(pr.body, files.map((f) => f.filename));
  if (!review.ok) {
    if (!labels.has('needs-self-review')) {
      await addLabel(n, 'needs-self-review');
      const how = review.required
        .map((k) => `- run the \`${RUBRICS[k].skill}\` skill and paste its whole "${RUBRICS[k].heading}" report`)
        .join('\n');
      await comment(
        n,
        `🤖 Thanks! Before this can be merged, the description needs a **self-review**: the grade report from the house grading skill, run on this PR's files before review.\n\n` +
          `${how}\n\n` +
          `What's missing now:\n${review.problems.map((p) => `- ${p}`).join('\n')}\n\n` +
          `The skills are in [\`.agents/skills/\`](https://github.com/${gh.repo}/tree/main/.agents/skills). An honest "needs work" is fine to report, but fixing what the grade finds before review is quicker for everyone. ` +
          `Editing the description is enough: the next check picks up the change. The pull request stays open in the meantime. See [CONTRIBUTING.md](https://github.com/${gh.repo}/blob/main/CONTRIBUTING.md#self-review-required).`,
      );
    }
    return 'needs-self-review';
  }
  if (labels.has('needs-self-review')) await removeLabel(n, 'needs-self-review');
  const filenames = files.map((f) => f.filename);
  const isMaintainer = MAINTAINERS.has(pr.author_association);
  const reviews = await gh.paginate(`/repos/{repo}/pulls/${n}/reviews`, 1000);
  const says = maintainerSays(pr, reviews);
  const candidate = { pr, n, slug: lane.slug, bug: lane.bug || null, filenames, labels, maintainer: isMaintainer, created: pr.created_at || null, score: null, issues: 0 };

  if (lane.lane === 'fix') {
    // A fix changes published text: it needs a maintainer's approval (their own need none).
    candidate.approved = isMaintainer || says.approved;
    return { candidate };
  }

  // Content: Copilot's review of this exact commit is the signal.
  const copilot = copilotVerdict(reviews, pr.head.sha);
  if (copilot.state !== 'pass') {
    if (labels.has('copilot-approved')) await removeLabel(n, 'copilot-approved');
    if (copilot.state === 'changes') {
      if (labels.has('copilot-missing')) await removeLabel(n, 'copilot-missing');
      if (!labels.has('copilot-changes')) {
        await addLabel(n, 'copilot-changes');
        await comment(
          n,
          `🤖 Copilot's review of this commit recommends changes that go beyond small notes. Content pull requests are merged on Copilot's verdict, so the way forward is to fix what it found and push: it reviews every push, and this pull request becomes mergeable when its verdict is "Approval recommended" or only low-severity notes remain. If you think a finding is wrong, say why in its thread; a maintainer can merge by hand.`,
        );
      }
      return 'copilot-changes';
    }
    // No review of this commit that the bot can read. No merge; the label says why.
    if (labels.has('copilot-changes')) await removeLabel(n, 'copilot-changes');
    if (!labels.has('copilot-missing')) await addLabel(n, 'copilot-missing');
    return 'copilot-missing';
  }
  for (const stale of ['copilot-changes', 'copilot-missing']) if (labels.has(stale)) await removeLabel(n, stale);
  if (!labels.has('copilot-approved')) await addLabel(n, 'copilot-approved');
  candidate.approved = !says.changesRequested; // a maintainer can still say no
  candidate.score = says.approved ? reviewScore(says.body, filenames) : null;
  candidate.issues = copilot.issues || 0;
  return { candidate };
}

/** The open, confirmed bug about this entry that the pull request says it closes, or null. */
async function confirmedBug(pr, slug) {
  for (const number of [...new Set(linkedIssues(pr.body))].slice(0, 5)) {
    const res = await gh.request('GET', `/repos/{repo}/issues/${number}`);
    if (!res.ok || res.data.pull_request || res.data.state !== 'open') continue;
    const names = new Set((res.data.labels || []).map((l) => l.name));
    if (!names.has('entry-bug') || !names.has('confirmed')) continue;
    if (!String(res.data.title || '').toLowerCase().startsWith(`[bug] ${slug}:`)) continue;
    return number;
  }
  return null;
}

async function merge(c, rivals = 0) {
  const { pr, n } = c;
  const res = await gh.request('PUT', `/repos/{repo}/pulls/${n}/merge`, {
    sha: pr.head.sha, // only merge exactly what CI checked
    merge_method: 'squash',
    commit_title: c.bug ? `entries/${c.slug}: fix #${c.bug} (#${n})` : `entries/${c.slug}: ${c.filenames.map((f) => f.split('/')[2]).join(', ')} (#${n})`,
    commit_message: c.bug ? 'Merged automatically by the fix lane.' : 'Merged automatically by the content lane.',
  });
  if (!res.ok) {
    log(`#${n}: merge failed: ${res.status} ${JSON.stringify(res.data)}`);
    return res.status === 405 || res.status === 409 ? 'waiting' : 'failed';
  }
  log(`#${n}: merged as ${res.data.sha}`);
  if (c.labels.has('collecting')) await removeLabel(n, 'collecting');
  await comment(
    n,
    `🤖 Merged automatically${rivals ? `, chosen from ${rivals + 1} attempts` : ''}. It will be live at ${SITE_URL}entries/${c.slug}/ in a few minutes.\n\nThis repository is an open experiment in machine-written, machine-merged content; see the [about page](${SITE_URL}about/).`,
  );
  return 'merged';
}

// Oldest first, so a burst is assessed, and ties are broken, in the order it arrived.
const open = await gh.paginate('/repos/{repo}/pulls?state=open&sort=created&direction=asc', 1000);
const tally = {};
const count = (result) => (tally[result] = (tally[result] || 0) + 1);
let merged = 0;
const full = () => merged >= MAX_MERGES;
const groups = new Map(); // what is being added -> outside candidates

for (const pr of open) {
  if (full()) break;
  let result;
  try {
    result = await assess(pr);
    if (result.candidate) {
      const c = result.candidate;
      if (!c.maintainer) {
        const key = groupKey(c.slug, c.filenames, c.bug);
        groups.set(key, [...(groups.get(key) || []), c]);
        continue;
      }
      // A maintainer's own pull request doesn't wait and doesn't compete.
      result = await merge(c);
    }
  } catch (e) {
    result = 'failed';
    log(`#${pr.number}: ${e.message}`);
  }
  count(result);
  if (result === 'merged') merged++;
}

for (const candidates of groups.values()) {
  try {
    const end = windowEnd(candidates, HOURS);
    if (now() < end) {
      // Still collecting attempts. Tell each author once.
      for (const c of candidates) {
        if (!c.labels.has('collecting')) {
          await addLabel(c.n, 'collecting');
          await comment(
            c.n,
            `🤖 Thanks! The checks pass. ${c.bug ? `Fixes for #${c.bug}` : 'Attempts at this'} are collected until **${fmt(end)}**; then the best one that passed review is merged. Several pull requests for the same thing are welcome here, so yours may have company.`,
          );
        }
        count('collecting');
      }
      continue;
    }
    const winner = pickWinner(candidates);
    if (!winner || full()) {
      for (const c of candidates) count(winner ? 'waiting' : 'awaiting-approval');
      continue;
    }
    const result = await merge(winner, candidates.length - 1);
    count(result);
    if (result !== 'merged') {
      for (const c of candidates) if (c !== winner) count('waiting');
      continue;
    }
    merged++;
    for (const c of candidates) {
      if (c === winner) continue;
      await addLabel(c.n, 'not-selected');
      if (c.labels.has('collecting')) await removeLabel(c.n, 'collecting');
      await comment(
        c.n,
        `🤖 Thank you for this. ${candidates.length} pull requests attempted the same thing, and #${winner.n} was merged${winner.score !== null ? ' on its review grade' : winner.bug ? '' : ", having the fewest notes from Copilot's review or being the earliest"}. ` +
          `This one stays open and won't be merged as it is. If it has something the merged version lacks (a demo, a translation, a correction), a new pull request with just that is welcome; otherwise, closing it yourself is appreciated.`,
      );
      count('not-selected');
    }
  } catch (e) {
    count('failed');
    log(`group of #${candidates.map((c) => c.n).join(', #')}: ${e.message}`);
  }
}
if (full()) log(`Reached ${MAX_MERGES} merges in this run; the next run continues.`);
log(`Open PRs: ${open.length}. ${JSON.stringify(tally)}`);

// Merges made with GITHUB_TOKEN don't trigger push workflows, so start the deploy and issue bot.
if (merged) {
  const ref = open[0]?.base.repo.default_branch || 'main';
  for (const wf of ['deploy.yml', 'issues.yml']) {
    const res = await gh.request('POST', `/repos/{repo}/actions/workflows/${wf}/dispatches`, { ref });
    log(`dispatch ${wf}: ${res.status}`);
  }
}
if (tally.failed) process.exitCode = 1;
