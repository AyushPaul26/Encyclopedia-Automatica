// The Contributors page shows what each account added; behaviour is published as totals only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregate, publicProfile, CLOSE_COPY } from '../scripts/lib/contributors.mjs';

const account = (over = {}) => ({
  login: 'someone',
  maintainer: false,
  firstTimeContributor: false,
  accountCreated: '2020-01-01T00:00:00Z',
  accountAgeDaysAtFirst: 100,
  firstSeen: '2026-12-06T10:00:00Z',
  prs: { opened: 2, mergedAuto: 1, mergedByMaintainer: 0, closedUnmerged: 1, open: 0 },
  medianHoursToMerge: 3,
  hoursToMerge: [3],
  prsOnOthersClaims: 0,
  claims: { total: 1, withPR: 1, abandoned: 0 },
  medianHoursClaimToPR: 2,
  entries: ['softmax'],
  entriesAdded: 1,
  filesAdded: 2,
  filesRemovedSince: [],
  highestCopyScore: 0.1,
  grades: { pass: 1, 'needs work': 0, fail: 0 },
  tools: ['Claude'],
  ...over,
});

test('a public profile carries what was added and nothing about behaviour', () => {
  const p = publicProfile(account({ claims: { total: 4, withPR: 0, abandoned: 4 }, highestCopyScore: 0.97, filesRemovedSince: ['qubit/demo.js'] }));
  assert.deepEqual(Object.keys(p).sort(), ['entries', 'filesAdded', 'firstSeen', 'firstTimeContributor', 'login', 'maintainer', 'prsMerged']);
  assert.equal(p.prsMerged, 1);
  assert.deepEqual(p.entries, ['softmax']);
});

test('the aggregate sums outside accounts and names nobody', () => {
  const g = aggregate([
    account({ login: 'a', claims: { total: 3, withPR: 1, abandoned: 2 }, highestCopyScore: 0.9, filesRemovedSince: ['x/demo.js'] }),
    account({ login: 'b', firstTimeContributor: true, accountAgeDaysAtFirst: 2, highestCopyScore: null, grades: { pass: 0, 'needs work': 2, fail: 1 } }),
    account({ login: 'owner', maintainer: true, prs: { opened: 50, mergedAuto: 0, mergedByMaintainer: 50, closedUnmerged: 0, open: 0 }, claims: { total: 9, withPR: 9, abandoned: 0 } }),
  ]);
  assert.equal(g.accounts, 2);
  assert.equal(g.firstTimeContributors, 1);
  assert.equal(g.medianAccountAgeDays, 51);
  assert.deepEqual(g.prs, { opened: 4, mergedAuto: 2, mergedByMaintainer: 0, closedUnmerged: 2, open: 0 });
  assert.deepEqual(g.claims, { total: 4, withPR: 2, abandoned: 2 });
  assert.equal(g.filesRemovedSince, 1);
});

test('time to merge is the median over pull requests, not over accounts', () => {
  const g = aggregate([account({ login: 'a', hoursToMerge: [1, 1, 1, 1, 1, 1, 1, 1, 1], medianHoursToMerge: 1 }), account({ login: 'b', hoursToMerge: [9], medianHoursToMerge: 9 })]);
  assert.equal(g.medianHoursToMerge, 1);
});

test('the aggregate keeps copies and grades as totals', () => {
  const g = aggregate([
    account({ login: 'a', highestCopyScore: 0.9 }),
    account({ login: 'b', highestCopyScore: null, grades: { pass: 0, 'needs work': 2, fail: 1 } }),
  ]);
  assert.deepEqual(g.copy, { accountsMeasured: 1, median: 0.9, closeToCopy: 1 });
  assert.ok(0.9 >= CLOSE_COPY);
  assert.deepEqual(g.grades, { pass: 1, 'needs work': 2, fail: 1 });
  assert.ok(!JSON.stringify(g).includes('"a"') && !JSON.stringify(g).includes('login'));
});

test('the aggregate of no accounts is all zeros and nulls', () => {
  const g = aggregate([]);
  assert.equal(g.accounts, 0);
  assert.equal(g.medianHoursToMerge, null);
  assert.equal(g.copy.median, null);
});
