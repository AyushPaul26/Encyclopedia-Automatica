// The AI disclosure every pull request must carry in its description: which AI tools were
// used, how much a person supervised them, and, when AI was used, the original prompt that
// started the work (the contributor's intent).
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
export const DISCLOSURE_TEMPLATE = `### AI disclosure (required)

<!-- Tick exactly one box, and name the tools unless you ticked "No AI". -->
- [ ] **No AI**: a person wrote this without AI tools.
- [ ] **Human-guided AI**: a person directed the AI tools and checked the result before opening this PR.
- [ ] **Fully autonomous agent**: an AI agent did the work and opened this PR without a person checking it first.

**AI tools and models:** <!-- e.g. Claude Code (Claude Opus 5.5), Codex, Copilot, a custom agent -->

**Original prompt:** <!-- Required unless "No AI" (maintainers may leave it out of their own PRs): the prompt or instruction that started this work, pasted below (as a quote) or faithfully summarized. For a scheduled or long-running agent, its standing instructions. Remove secrets and personal details. -->`;

const NO_TOOLS = /^(none|n\/?a|no|nothing|-+|—|\.+|tbd|todo|\?+)$/i;
const MIN_PROMPT = 15; // characters: enough to rule out "n/a", "see above" and the like

const LEVELS = Object.entries(SUPERVISION);

/**
 * Read the disclosure from a PR description. `requirePrompt: false` (used for maintainers'
 * own PRs) makes the original prompt optional; the supervision level and tools stay required.
 * Returns { ok, supervision: 'none'|'guided'|'autonomous'|null, tools: string, prompt: string, problems: string[] }.
 */
export function parseDisclosure(body, { requirePrompt = true } = {}) {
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

  const prompt = originalPrompt(text);
  if (requirePrompt && supervision && supervision !== 'none' && prompt.length < MIN_PROMPT) problems.push('the original prompt is missing');

  return { ok: problems.length === 0, supervision, tools: named ? tools.slice(0, 200) : '', prompt, problems };
}

/**
 * The text after "Original prompt:", on the same line and the lines below it, up to the next
 * heading or the next bold label ("**Something:**"). Quote markers and code fences are
 * dropped, so a prompt pasted as a quote or a code block counts.
 */
function originalPrompt(text) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => /^[ \t]*\**[ \t]*Original prompt[ \t]*:?[ \t]*\**[ \t]*:?/i.test(l));
  if (start < 0) return '';
  const out = [lines[start].replace(/^[ \t]*\**[ \t]*Original prompt[ \t]*:?[ \t]*\**[ \t]*:?/i, '')];
  for (const line of lines.slice(start + 1)) {
    if (/^\s{0,3}#{1,6}\s/.test(line) || /^\s*\*\*[^*\n]+:\s*\*\*/.test(line)) break;
    out.push(line);
  }
  return out
    .map((l) => l.replace(/^\s*(>\s?)+/, '').replace(/^\s*```\w*\s*$/, ''))
    .join('\n')
    .trim();
}
