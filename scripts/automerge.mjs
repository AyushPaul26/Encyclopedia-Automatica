// Merge a pull request automatically if it is in the content lane and CI passed.
//
// Runs from .github/workflows/automerge.yml on `workflow_run`, with write access.
// It runs the code on main (never the PR's code), installs nothing, and decides the
// lane from the GitHub API's list of changed files, not from anything the PR says.
//
// Inputs (environment): GITHUB_TOKEN, GITHUB_REPOSITORY, HEAD_SHA, WORKFLOW_PATH, SITE_URL (optional)

import { classifyPR } from './lib/rules.mjs';
import { client } from './lib/github.mjs';

const { HEAD_SHA, WORKFLOW_PATH } = process.env;
const gh = client();
const SITE_URL = (process.env.SITE_URL || `https://${gh.repo.split('/')[0].toLowerCase()}.github.io/${gh.repo.split('/')[1]}/`).replace(/\/?$/, '/');
const log = (...a) => console.log(...a);
const clean = (s) => String(s).replace(/[\r\n]/g, ' ').slice(0, 300);

if (WORKFLOW_PATH !== '.github/workflows/ci.yml') {
  log(`Ignoring run of ${WORKFLOW_PATH}: only the CI workflow on main counts.`);
  process.exit(0);
}
if (!/^([0-9a-f]{40}|[0-9a-f]{64})$/.test(HEAD_SHA || '')) throw new Error('HEAD_SHA is missing or malformed');

// Fork PRs don't appear in workflow_run.pull_requests, so find the PR by its head commit.
const open = await gh.paginate('/repos/{repo}/pulls?state=open&sort=updated&direction=desc', 500);
const pr = open.find((p) => p.head.sha === HEAD_SHA);
if (!pr) {
  log(`No open PR has head ${HEAD_SHA}; it was probably updated or closed. Nothing to do.`);
  process.exit(0);
}
const n = pr.number;
log(`PR #${n} by @${pr.user.login}`);

if (pr.draft) {
  log('Draft PR; skipping.');
  process.exit(0);
}
if (pr.base.ref !== pr.base.repo.default_branch) {
  log(`PR targets ${pr.base.ref}, not the default branch; skipping.`);
  process.exit(0);
}
const labels = pr.labels.map((l) => l.name);
if (labels.includes('no-automerge')) {
  log('Labelled no-automerge; skipping.');
  process.exit(0);
}

const files = await gh.paginate(`/repos/{repo}/pulls/${n}/files`, 3000);
const lane = classifyPR(files.map((f) => ({ filename: f.filename, status: f.status })));

if (lane.lane !== 'content') {
  log(`Engine lane:\n${lane.reasons.join('\n')}`);
  if (!labels.includes('needs-review')) {
    await gh.request('POST', `/repos/{repo}/issues/${n}/labels`, { labels: ['needs-review'] });
    await gh.request('POST', `/repos/{repo}/issues/${n}/comments`, {
      body:
        `🤖 Thanks! This pull request can't be merged automatically, so it will wait for a human maintainer.\n\n` +
        lane.reasons.slice(0, 15).map((r) => `- ${clean(r)}`).join('\n') +
        (lane.reasons.length > 15 ? `\n- …and ${lane.reasons.length - 15} more.` : '') +
        `\n\nAutomatic merges only **add new files to a single \`entries/<slug>/\` folder**. ` +
        `If you meant to add an entry, a demo or a translation, see [CONTRIBUTING.md](https://github.com/${gh.repo}/blob/main/CONTRIBUTING.md).`,
    });
  }
  process.exit(0);
}

// Wait for GitHub to compute mergeability.
let state = pr;
for (let i = 0; i < 6 && (state.mergeable === null || state.mergeable === undefined); i++) {
  await new Promise((r) => setTimeout(r, 3000));
  state = (await gh.request('GET', `/repos/{repo}/pulls/${n}`)).data;
}
if (state.head.sha !== HEAD_SHA) {
  log('The PR changed while we were checking; the next CI run will handle it.');
  process.exit(0);
}
if (state.mergeable === false) {
  log('PR has conflicts (probably someone else added the same entry first).');
  await gh.request('POST', `/repos/{repo}/issues/${n}/comments`, {
    body: `🤖 This pull request conflicts with \`main\`, most likely because \`entries/${lane.slug}/\` already has a file with the same name. Pick another entry from the [wanted list](${SITE_URL}wanted/) or add something it is missing.`,
  });
  process.exit(0);
}

const merge = await gh.request('PUT', `/repos/{repo}/pulls/${n}/merge`, {
  sha: HEAD_SHA, // only merge exactly what CI checked
  merge_method: 'squash',
  commit_title: `entries/${lane.slug}: ${files.map((f) => f.filename.split('/')[2]).join(', ')} (#${n})`,
  commit_message: `Merged automatically by the content lane.`,
});
if (!merge.ok) {
  log(`Merge failed: ${merge.status} ${JSON.stringify(merge.data)}`);
  process.exit(merge.status === 405 || merge.status === 409 ? 0 : 1);
}
log(`Merged #${n} as ${merge.data.sha}`);

await gh.request('POST', `/repos/{repo}/issues/${n}/comments`, {
  body: `🤖 Merged automatically. It will be live at ${SITE_URL}entries/${lane.slug}/ in a few minutes.\n\nThis repository is an open experiment in machine-written, machine-merged content; see the [about page](${SITE_URL}about/).`,
});

// Merges made with GITHUB_TOKEN don't trigger push workflows, so start the deploy and issue bot.
for (const wf of ['deploy.yml', 'issues.yml']) {
  const res = await gh.request('POST', `/repos/{repo}/actions/workflows/${wf}/dispatches`, { ref: pr.base.ref });
  log(`dispatch ${wf}: ${res.status}`);
}
