// The self-review every content pull request must carry in its description: the report of
// the house grading skill (grade-article for an entry or translation, grade-demo for a demo),
// run by the contributor before opening the PR.
//
// No dependencies on purpose: the privileged auto-merge job imports it without npm install.
// The description is a stranger's text: this only reads it, and nothing here is echoed back.
// A self-grade is not trusted as a verdict on the work (the maintainer review grades again);
// this only checks that the grading was done and reported in the skill's format.

export const RUBRICS = {
  article: {
    heading: 'Article grade',
    skill: 'grade-article',
    criteria: ['Accuracy', 'Sourcing', 'Clarity', 'Structure', 'Coverage', 'Neutrality', 'Linking', 'Originality'],
    critical: ['Accuracy', 'Originality'], // ≤ 3 on these is a fail
  },
  demo: {
    heading: 'Demo grade',
    skill: 'grade-demo',
    criteria: ['Faithfulness', 'Insight', 'Interactivity', 'Clarity', 'Robustness', 'Performance', 'Accessibility'],
    critical: ['Faithfulness', 'Robustness'],
  },
};

/** The verdict a rubric's rules give for these scores ({ criterion: 1..5 }). */
export function verdictFor(kind, scores) {
  const { criteria, critical } = RUBRICS[kind];
  const values = criteria.map((c) => scores[c]);
  if (values.some((v) => v <= 2) || critical.some((c) => scores[c] <= 3)) return 'fail';
  if (values.some((v) => v === 3)) return 'needs work';
  return 'pass';
}

/** Which grade reports a content PR needs, from the files it adds. */
export function requiredReviews(filenames) {
  const need = new Set();
  for (const f of filenames) {
    const name = f.split('/').pop();
    if (/^index(\.[a-z]{2})?\.md$/.test(name)) need.add('article');
    if (/^demo(-[\w-]+)?\.js$/.test(name)) need.add('demo');
  }
  return [...need];
}

/**
 * Find the grade reports in a PR description. Each starts at a heading (any level) such as
 * "## Article grade: entries/x/" and runs to the next heading of the same or a higher level.
 * Returns { article: [...reports], demo: [...reports] }, each report
 * { verdict, scores, missing: [criteria without a 1–5 score] }.
 */
export function parseSelfReview(body) {
  const text = String(body || '')
    .replace(/<!--[\s\S]*?(-->|$)/g, '') // template hints are not reports
    .replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const found = { article: [], demo: [] };

  for (let i = 0; i < lines.length; i++) {
    const h = /^\s{0,3}(#{1,6})\s+(Article grade|Demo grade)\b/i.exec(lines[i]);
    if (!h) continue;
    const level = h[1].length;
    const kind = h[2].toLowerCase().startsWith('article') ? 'article' : 'demo';
    let end = i + 1;
    while (end < lines.length) {
      const next = /^\s{0,3}(#{1,6})\s/.exec(lines[end]);
      if (next && next[1].length <= level) break;
      end++;
    }
    const section = lines.slice(i, end).join('\n');
    const verdict = /Verdict:\s*\**\s*(pass|needs work|fail)\b/i.exec(section)?.[1].toLowerCase() || null;
    const scores = {};
    for (const c of RUBRICS[kind].criteria) {
      const row = new RegExp(`^\\s*\\|\\s*\\**\\s*${c}\\s*\\**\\s*\\|\\s*\\**\\s*([1-5])(?:\\s*/\\s*5)?\\s*\\**\\s*\\|`, 'im').exec(section);
      if (row) scores[c] = Number(row[1]);
    }
    const missing = RUBRICS[kind].criteria.filter((c) => !(c in scores));
    found[kind].push({ verdict, scores, missing });
    i = end - 1;
  }
  return found;
}

/**
 * Does the description carry every grade report these added files need, complete and
 * consistent? Returns { ok, required, problems }.
 */
export function checkSelfReview(body, filenames) {
  const required = requiredReviews(filenames);
  const found = parseSelfReview(body);
  const problems = [];
  for (const kind of required) {
    const { heading, skill } = RUBRICS[kind];
    const reports = found[kind];
    if (!reports.length) {
      problems.push(`no "${heading}" report from the ${skill} skill`);
      continue;
    }
    for (const r of reports) {
      if (r.missing.length) problems.push(`the ${heading} report has no 1–5 score for ${r.missing.join(', ')}`);
      if (!r.verdict) problems.push(`the ${heading} report has no verdict (pass, needs work or fail)`);
      else if (!r.missing.length && r.verdict !== verdictFor(kind, r.scores)) {
        problems.push(`the ${heading} report's verdict ("${r.verdict}") doesn't match its scores (they give "${verdictFor(kind, r.scores)}")`);
      }
    }
  }
  return { ok: problems.length === 0, required, problems };
}
