// Stale pull requests: the rules, shared by the stale bot (scripts/stale.mjs) and the
// contributors page. No dependencies: privileged jobs import it without npm install.

export const STALE_HOURS = 72; // this long without the requested change, a PR is labelled stale
export const STALE_LABEL = 'stale';
export const WAITING_LABELS = ['needs-disclosure', 'needs-self-review', 'needs-source']; // requirements the robot asks for
export const MAINTAINERS = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);
export const LINK_RE = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+#(\d+)/gi;

/** Issue numbers a PR says it closes. */
export function linkedIssues(body) {
  return [...String(body || '').matchAll(LINK_RE)].map((m) => Number(m[1]));
}

export const hoursBetween = (a, b) => (new Date(b) - new Date(a)) / 3.6e6;

/** Does a fix's description give its source: a line "Source: … https://…"? */
export function hasSourceLine(body) {
  const text = String(body || '').replace(/<!--[\s\S]*?(-->|$)/g, '');
  return /^\s*(?:[-*]\s*)?\**sources?\**\s*:\**\s*\S*.*https:\/\/\S+/im.test(text);
}
