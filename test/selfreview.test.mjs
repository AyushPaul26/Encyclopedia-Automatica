// The self-review (grade report) parser used by the auto-merge job.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSelfReview, parseSelfReview, requiredReviews, verdictFor, RUBRICS } from '../scripts/lib/selfreview.mjs';

export const report = (kind, scores = {}, verdict, heading = '##') => {
  const { criteria } = RUBRICS[kind];
  const s = Object.fromEntries(criteria.map((c) => [c, scores[c] ?? 4]));
  const v = verdict ?? verdictFor(kind, s);
  return [
    `${heading} ${RUBRICS[kind].heading}: entries/x/`,
    '',
    `Graded: 2026-12-07 · Grader: Some Agent · Verdict: **${v}**`,
    '',
    '| Criterion | Score | Reason |',
    '|---|---|---|',
    ...criteria.map((c) => `| ${c} | ${s[c]} | because |`),
  ].join('\n');
};

test('which reports a PR needs depends on the files it adds', () => {
  assert.deepEqual(requiredReviews(['entries/x/meta.yml', 'entries/x/index.md']), ['article']);
  assert.deepEqual(requiredReviews(['entries/x/index.fr.md']), ['article']);
  assert.deepEqual(requiredReviews(['entries/x/demo.js']), ['demo']);
  assert.deepEqual(requiredReviews(['entries/x/demo-bloch-sphere.js', 'entries/x/index.md']).sort(), ['article', 'demo']);
  assert.deepEqual(requiredReviews(['entries/x/figure.png']), []);
});

test('verdicts follow the skills\' rules', () => {
  assert.equal(verdictFor('article', Object.fromEntries(RUBRICS.article.criteria.map((c) => [c, 4]))), 'pass');
  assert.equal(verdictFor('article', { ...Object.fromEntries(RUBRICS.article.criteria.map((c) => [c, 4])), Linking: 3 }), 'needs work');
  assert.equal(verdictFor('article', { ...Object.fromEntries(RUBRICS.article.criteria.map((c) => [c, 5])), Accuracy: 3 }), 'fail');
  assert.equal(verdictFor('demo', { ...Object.fromEntries(RUBRICS.demo.criteria.map((c) => [c, 5])), Robustness: 3 }), 'fail');
  assert.equal(verdictFor('demo', { ...Object.fromEntries(RUBRICS.demo.criteria.map((c) => [c, 5])), Insight: 2 }), 'fail');
});

test('a complete, consistent report passes, whatever its verdict', () => {
  const files = ['entries/x/index.md'];
  assert.equal(checkSelfReview(report('article'), files).ok, true);
  assert.equal(checkSelfReview(report('article', { Linking: 3 }), files).ok, true, 'an honest "needs work" is allowed');
  assert.equal(checkSelfReview(report('article', {}, undefined, '###'), files).ok, true, 'any heading level');
});

test('a missing report is reported', () => {
  const d = checkSelfReview('Adds an entry.\nVerdict: pass', ['entries/x/index.md']);
  assert.deepEqual(d.problems, ['no "Article grade" report from the grade-article skill']);
  const both = checkSelfReview(report('article'), ['entries/x/index.md', 'entries/x/demo.js']);
  assert.deepEqual(both.problems, ['no "Demo grade" report from the grade-demo skill']);
});

test('missing scores, a missing verdict and a verdict that contradicts the scores are reported', () => {
  const files = ['entries/x/index.md'];
  const partial = report('article').split('\n').filter((l) => !l.startsWith('| Linking') && !l.startsWith('| Neutrality')).join('\n');
  assert.deepEqual(checkSelfReview(partial, files).problems, ['the Article grade report has no 1–5 score for Neutrality, Linking']);

  const noVerdict = report('article').replace(/Verdict: \*\*pass\*\*/, '');
  assert.deepEqual(checkSelfReview(noVerdict, files).problems, ['the Article grade report has no verdict (pass, needs work or fail)']);

  const inflated = report('article', { Linking: 1 }, 'pass');
  assert.deepEqual(checkSelfReview(inflated, files).problems, ['the Article grade report\'s verdict ("pass") doesn\'t match its scores (they give "fail")']);
});

test('scores written as "4/5" or in bold still count; a template hint in a comment does not', () => {
  const styled = report('article').replace('| Accuracy | 4 |', '| **Accuracy** | **4/5** |');
  assert.equal(checkSelfReview(styled, ['entries/x/index.md']).ok, true);
  assert.equal(checkSelfReview(`<!-- ${report('article')} -->`, ['entries/x/index.md']).ok, false);
});

test('a report ends at the next heading of the same level', () => {
  const body = `${report('article')}\n\n## Notes\n\nVerdict: pass`;
  const [r] = parseSelfReview(body).article;
  assert.equal(r.verdict, 'pass');
  const cut = `${report('article').split('\n').slice(0, 3).join('\n')}\n\n## Notes\n${report('article').split('\n').slice(3).join('\n')}`;
  assert.equal(checkSelfReview(cut, ['entries/x/index.md']).ok, false, 'a table under another heading is not part of the report');
});

test('only grade reports are needed for files that have a rubric', () => {
  assert.equal(checkSelfReview('', ['entries/x/figure.png']).ok, true);
});
