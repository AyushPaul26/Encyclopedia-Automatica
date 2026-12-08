// The AI disclosure every pull request is asked to carry in its description: how much a
// person supervised the work, and which AI tools were used. It is asked for, not enforced:
// the merge bot labels a PR without it `undisclosed` and merges it all the same.
//
// No dependencies on purpose: the privileged auto-merge job imports it without npm install.
// The description is a stranger's text: this only reads it, and nothing here is ever echoed
// back into a comment.

/** The three supervision levels, as they appear in the PR template. */
export const SUPERVISION = {
  none: 'No AI',
  guided: 'Human-guided AI',
  autonomous: 'Fully autonomous agent',
};

/** The block to paste into a PR description, also used by the bot's reminder comment. */
export const DISCLOSURE_TEMPLATE = `### AI disclosure

<!-- Tick exactly one box, and name the tools unless you ticked "No AI". -->
- [ ] **No AI**: a person wrote this without AI tools.
- [ ] **Human-guided AI**: a person directed the AI tools and checked the result before opening this PR.
- [ ] **Fully autonomous agent**: an AI agent did the work and opened this PR without a person checking it first.

**AI tools and models:** <!-- e.g. Claude Code (Claude Opus 5.5), Codex, Copilot, a custom agent -->`;

const NO_TOOLS = /^(none|n\/?a|no|nothing|-+|—|\.+|tbd|todo|\?+)$/i;

const LEVELS = Object.entries(SUPERVISION);

/**
 * Read the disclosure from a PR description.
 * Returns { ok, supervision: 'none'|'guided'|'autonomous'|null, tools: string, problems: string[] }.
 */
export function parseDisclosure(body) {
  const text = String(body || '')
    .replace(/<!--[\s\S]*?(-->|$)/g, '') // template hints are not answers
    .replace(/\r\n?/g, '\n');
  const problems = [];

  const ticked = new Set();
  for (const line of text.split('\n')) {
    const m = /^\s*[-*+]\s*\[([ xX])\]\s*\**\s*(.+)$/.exec(line);
    if (!m || m[1] === ' ') continue;
    for (const [key, label] of LEVELS) if (m[2].toLowerCase().startsWith(label.toLowerCase())) ticked.add(key);
  }
  const supervision = ticked.size === 1 ? [...ticked][0] : null;
  if (ticked.size === 0) problems.push('no supervision level is ticked');
  if (ticked.size > 1) problems.push('more than one supervision level is ticked');

  const m = /^[ \t]*\**[ \t]*AI tools and models[ \t]*:?[ \t]*\**[ \t]*:?[ \t]*(.*)$/im.exec(text);
  const tools = (m?.[1] || '').replace(/[*_`]/g, '').trim();
  const named = tools !== '' && !NO_TOOLS.test(tools);
  if (supervision && supervision !== 'none' && !named) problems.push('the AI tools and models are not named');

  return { ok: problems.length === 0, supervision, tools: named ? tools.slice(0, 200) : '', problems };
}

