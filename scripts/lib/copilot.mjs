// Copilot's review as the merge signal for content pull requests.
// No dependencies: the privileged auto-merge job imports it without npm install.
//
// The repository asks Copilot to review every pull request. Its review is a comment review
// from the bot account below, tied to a commit, that opens with a verdict heading
// ("Approval recommended" or "Changes recommended") and lists its open issues, each with a
// severity. The format is GitHub's and undocumented, so everything here fails closed: a
// review that can't be read is not a pass.

export const COPILOT_LOGINS = new Set(['copilot-pull-request-reviewer[bot]', 'Copilot']);
export const NIT = 'low'; // issues of this severity don't block

/**
 * Read one review's text: { verdict: 'approve' | 'changes' | null, count: open issues or null,
 * severities: [...] }. Only the first lines can hold the verdict, and it must be a heading.
 */
export function parseCopilotReview(body) {
  const text = String(body || '').replace(/\r\n?/g, '\n');
  const heading = /^\s{0,3}#{1,6}[ \t]+(?:[^\sA-Za-z]+[ \t]+)?(Approval recommended|Changes recommended)[ \t]*$/im.exec(text.slice(0, 600));
  const verdict = heading ? (heading[1].toLowerCase().startsWith('approval') ? 'approve' : 'changes') : null;
  const n = /(\d+)\s+open issues?\b/i.exec(text);
  const count = n ? Number(n[1]) : /\bNo open issues\b/i.test(text) ? 0 : null;
  const severities = [...text.matchAll(/alt="([A-Za-z]+) severity"/g)].map((m) => m[1].toLowerCase());
  return { verdict, count, severities };
}

/**
 * Copilot's verdict on exactly this commit: { state: 'pass' | 'changes' | 'missing', issues }.
 * - pass: "Approval recommended", or "Changes recommended" where every open issue is a nit.
 * - changes: it found something above a nit.
 * - missing: no review of this commit by Copilot's bot account, or one that can't be read.
 * A review typed by a person, whatever it says, is not Copilot's.
 */
export function copilotVerdict(reviews, headSha) {
  const mine = (reviews || []).filter((r) => r.user && r.user.type === 'Bot' && COPILOT_LOGINS.has(r.user.login) && r.commit_id === headSha);
  const last = mine.at(-1); // the API lists reviews oldest first
  if (!last) return { state: 'missing', issues: null };
  const { verdict, count, severities } = parseCopilotReview(last.body);
  if (verdict === 'approve') return count === null || count === 0 ? { state: 'pass', issues: 0 } : { state: 'missing', issues: null };
  if (verdict === 'changes') {
    // Every listed issue must be accounted for before calling them all nits.
    if (count === null || count < 1 || severities.length !== count) return { state: 'changes', issues: count };
    return severities.every((s) => s === NIT) ? { state: 'pass', issues: count } : { state: 'changes', issues: count };
  }
  return { state: 'missing', issues: null };
}
