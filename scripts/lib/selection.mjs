// Best of several: how the merge bot chooses between pull requests that add the same thing.
// No dependencies: the privileged auto-merge job imports it without npm install.

import { RUBRICS, parseSelfReview, requiredReviews } from './selfreview.mjs';

export const COLLECT_HOURS = 24; // attempts are collected this long after the first one was opened

/**
 * What a content pull request adds, as a key: pull requests with the same key compete.
 * Anything that brings the article itself (index.md or meta.yml) is an attempt at the entry.
 * Otherwise it is the exact set of files, so two demo.js compete and a French and a Spanish
 * translation don't.
 */
export function groupKey(slug, filenames, bug = null) {
  if (bug) return `fix:#${bug}`; // fixes compete when they close the same bug
  const names = filenames.map((f) => f.split('/').pop()).sort();
  const what = names.includes('index.md') || names.includes('meta.yml') ? 'entry' : names.join('+');
  return `${slug}:${what}`;
}

/**
 * The grade a maintainer's approving review gave, from 0 to 1, or null if the review has no
 * complete grade report for what the pull request adds. It reads the same report format as
 * the self-review (an "Article grade" or "Demo grade" heading and a table of 1–5 scores).
 * With several reports of a kind, the last one counts.
 */
export function reviewScore(reviewBody, filenames) {
  const required = requiredReviews(filenames);
  if (!required.length) return null;
  const found = parseSelfReview(reviewBody);
  let total = 0;
  for (const kind of required) {
    const report = found[kind].at(-1);
    if (!report || report.missing.length) return null;
    const { criteria } = RUBRICS[kind];
    total += criteria.reduce((sum, c) => sum + report.scores[c], 0) / (5 * criteria.length);
  }
  return total / required.length;
}

/** When collecting ends for these candidates: `hours` after the earliest was opened. */
export function windowEnd(candidates, hours = COLLECT_HOURS) {
  const opened = Math.min(...candidates.map((c) => Date.parse(c.created) || 0));
  return new Date(opened + hours * 3.6e6);
}

/**
 * The candidate to merge, among those that passed: the highest grade from a maintainer's
 * approving review (a graded one beats an ungraded one); then the fewest notes from Copilot;
 * then the earliest opened. Null if none passed.
 */
export function pickWinner(candidates) {
  const approved = candidates.filter((c) => c.approved);
  if (!approved.length) return null;
  const opened = (c) => Date.parse(c.created) || 0;
  return [...approved].sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || (a.issues || 0) - (b.issues || 0) || opened(a) - opened(b) || a.n - b.n)[0];
}
