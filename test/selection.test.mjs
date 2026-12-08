// Best of several: grouping, grading and choosing between pull requests that add the same thing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { groupKey, pickWinner, reviewScore, windowEnd } from '../scripts/lib/selection.mjs';
import { RUBRICS } from '../scripts/lib/selfreview.mjs';

const report = (kind, score) =>
  [`## ${RUBRICS[kind].heading}: entries/x/`, '', 'Verdict: **pass**', '', '| Criterion | Score | Reason |', '|---|---|---|', ...RUBRICS[kind].criteria.map((c) => `| ${c} | ${score} | ok |`)].join('\n');
const entry = ['entries/x/index.md', 'entries/x/meta.yml'];

test('pull requests compete when they add the same thing', () => {
  assert.equal(groupKey('x', entry), groupKey('x', [...entry, 'entries/x/demo.js']), 'an entry with a demo is still an attempt at the entry');
  assert.equal(groupKey('x', ['entries/x/demo.js']), groupKey('x', ['entries/x/demo.js']));
  assert.notEqual(groupKey('x', ['entries/x/index.fr.md']), groupKey('x', ['entries/x/index.es.md']), 'two languages are two things');
  assert.notEqual(groupKey('x', entry), groupKey('y', ['entries/y/index.md', 'entries/y/meta.yml']));
  assert.notEqual(groupKey('x', entry), groupKey('x', ['entries/x/demo.js']));
});

test("the grade comes from the approving review's report", () => {
  assert.equal(reviewScore(report('article', 5), entry), 1);
  assert.equal(reviewScore(report('article', 4), entry), 0.8);
  assert.equal(reviewScore('Looks good to me.', entry), null, 'no report, no grade');
  assert.equal(reviewScore(report('demo', 5), entry), null, 'the wrong kind of report');
  assert.equal(reviewScore(`${report('article', 5)}\n\n${report('demo', 3)}`, [...entry, 'entries/x/demo.js']), 0.8, 'an entry with a demo averages both');
  assert.equal(reviewScore(report('article', 5).replace(/\| Accuracy \|[^\n]*\n/, ''), entry), null, 'an incomplete report');
});

test('collecting ends a fixed time after the first attempt', () => {
  const c = [{ created: '2026-12-08T10:00:00Z' }, { created: '2026-12-08T06:00:00Z' }];
  assert.equal(windowEnd(c, 24).toISOString(), '2026-12-09T06:00:00.000Z');
  assert.equal(windowEnd(c, 0).toISOString(), '2026-12-08T06:00:00.000Z');
});

test('the best approved attempt wins; the earliest on a tie', () => {
  const c = (n, approved, score, created) => ({ n, approved, score, created });
  assert.equal(pickWinner([c(1, false, null, '2026-12-08T01:00:00Z')]), null);
  assert.equal(pickWinner([c(1, true, 0.7, '2026-12-08T01:00:00Z'), c(2, true, 0.9, '2026-12-08T02:00:00Z')]).n, 2);
  assert.equal(pickWinner([c(1, false, null, '2026-12-08T01:00:00Z'), c(2, true, 0.6, '2026-12-08T02:00:00Z')]).n, 2, 'only approved attempts can win');
  assert.equal(pickWinner([c(1, true, 0.8, '2026-12-08T03:00:00Z'), c(2, true, 0.8, '2026-12-08T02:00:00Z')]).n, 2);
  assert.equal(pickWinner([c(1, true, null, '2026-12-08T01:00:00Z'), c(2, true, 0.5, '2026-12-08T02:00:00Z')]).n, 2, 'a graded review beats an ungraded one');
});
