// Validate entries.
//
//   node scripts/validate.mjs --all             validate every entry and look for copied content
//   node scripts/validate.mjs --changed <base>  validate all entries, and report the lane
//                                               of the changes since <base> (CI uses this)
//
// The lane reported here is informational. The auto-merge job decides the lane
// again from the GitHub API, with the code on main, before it merges anything.

import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { classifyPR } from './lib/rules.mjs';
import { listSlugs, loadEntry } from './lib/entries.mjs';
import { describeDuplicate, findDuplicates } from './lib/duplicates.mjs';
import { loadPaths } from './lib/paths.mjs';

const args = process.argv.slice(2);
const summary = [];
let failed = false;

let changedFiles = null; // "slug/file" paths this PR adds or changes, in --changed mode
const statusMap = { A: 'added', M: 'modified', D: 'removed', R: 'renamed', C: 'copied', T: 'changed' };

if (args[0] === '--changed') {
  const base = args[1];
  if (!base) throw new Error('--changed needs a base ref');
  const out = execFileSync('git', ['diff', '--name-status', '--no-renames', `${base}...HEAD`], { encoding: 'utf8' });
  const files = out
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [s, filename] = line.split('\t');
      return { filename, status: statusMap[s[0]] || 'changed' };
    });
  changedFiles = new Set(
    files.filter((f) => f.status !== 'removed' && f.filename.startsWith('entries/')).map((f) => f.filename.slice('entries/'.length)),
  );
  const lane = classifyPR(files);
  if (lane.lane === 'content') {
    summary.push(`### Lane: content ✅\n\nThis PR adds to \`entries/${lane.slug}/\`. If the checks pass and Copilot's automatic review passes it, it will be merged automatically.`);
  } else {
    summary.push(
      `### Lane: engine 🧑‍🔧\n\nThis PR will wait for a human maintainer, because:\n\n${lane.reasons.map((r) => `- ${r}`).join('\n')}\n\nOne exception: a small edit to an entry's text is merged automatically when it fixes a confirmed bug (see "Bugs in entries" in CONTRIBUTING.md).`,
    );
  }
}

const slugs = listSlugs();
const allErrors = [];
const loaded = [];
for (const slug of slugs) {
  const { entry, errors } = loadEntry(slug);
  allErrors.push(...errors);
  if (entry) loaded.push(entry);
}
// Copies of other entries' demos or articles, and "translations" that aren't translated.
// On a PR, only the files it adds or changes are checked, so an old duplicate on main
// can't block unrelated PRs (`--all` still reports it).
for (const d of findDuplicates(loaded, changedFiles)) allErrors.push(describeDuplicate(d));

// Learning paths.
const { paths, errors: pathErrors } = loadPaths();
allErrors.push(...pathErrors);

if (allErrors.length) {
  failed = true;
  summary.push(`### Validation failed ❌\n\n${allErrors.map((e) => `- ${e}`).join('\n')}`);
  for (const e of allErrors) console.error(`::error::${e}`);
} else {
  summary.push(`### Validation passed ✅\n\n${slugs.length} entries and ${paths.length} learning paths are valid.`);
}

const text = summary.join('\n\n');
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
process.exit(failed ? 1 : 0);
