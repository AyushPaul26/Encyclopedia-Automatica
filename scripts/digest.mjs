// Post the weekly "This week in Encyclopedia Automatica" issue.
//
//   node scripts/digest.mjs            post it (needs GITHUB_TOKEN with issues: write)
//   node scripts/digest.mjs --dry-run  print it instead
//
// Covers the 7 days before now: new entries, demos, translations and learning paths
// (from git), pull requests and new contributors, the busiest discussions, and what is
// wanted next. Closes the previous digest issue with a link to the new one.
import { execFileSync } from 'node:child_process';
import { listSlugs, loadEntry, ROOT } from './lib/entries.mjs';
import { loadPaths } from './lib/paths.mjs';
import { github } from './lib/github.mjs';

const DRY = process.argv.includes('--dry-run');
const REPO = process.env.GITHUB_REPOSITORY || 'yolo-hipster/Encyclopedia-Automatica';
const [OWNER, NAME] = REPO.split('/');
const SITE = `https://${OWNER.toLowerCase()}.github.io/${NAME}/`;
const LABEL = 'digest';
const gh = github();

const now = new Date();
const since = new Date(now - 7 * 864e5);
const sinceIso = since.toISOString();
const fmt = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const range = `${fmt(since)}–${fmt(now)}, ${now.getUTCFullYear()}`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// --- From git: what was added to the encyclopedia this week ---------------------------
const added = execFileSync('git', ['log', `--since=${sinceIso}`, '--diff-filter=A', '--format=@@%an', '--name-only', '--', 'entries/', 'paths/'], { cwd: ROOT, encoding: 'utf8' });
const adds = { entries: [], demos: [], translations: [], paths: [] };
let author = null;
for (const line of added.split('\n')) {
  if (line.startsWith('@@')) author = line.slice(2);
  else if (/^entries\/([^_/][^/]*)\/index\.md$/.test(line)) adds.entries.push({ slug: line.split('/')[1], author });
  else if (/^entries\/([^_/][^/]*)\/demo(-[a-z0-9-]+)?\.js$/.test(line)) adds.demos.push({ slug: line.split('/')[1], file: line.split('/')[2], author });
  else if (/^entries\/([^_/][^/]*)\/index\.[a-z]{2}\.md$/.test(line)) adds.translations.push({ slug: line.split('/')[1], lang: line.split('.')[1], author });
  else if (/^paths\/[a-z0-9-]+\.yml$/.test(line)) adds.paths.push({ slug: line.slice(6, -4), author });
}
const entries = new Map(listSlugs().map((s) => [s, loadEntry(s).entry]).filter(([, e]) => e));
// Skip anything removed since it was added (an entry, or one of its demo or translation files).
const live = (list) =>
  list.filter((x) => {
    const e = entries.get(x.slug);
    if (!e) return false;
    if (x.file) return (e.demos || []).some((d) => d.file === x.file);
    if (x.lang) return !!e.translations[x.lang];
    return true;
  });
const capped = (lines, n = 10) => (lines.length > n ? [...lines.slice(0, n), `- …and ${lines.length - n} more`] : lines);
const title = (slug) => entries.get(slug)?.meta.title || slug;
const { paths } = loadPaths();

// --- From GitHub: pull requests, contributors, discussions ----------------------------
const prs = await gh.all(`/repos/${REPO}/pulls?state=all&sort=created&direction=desc`, 600);
const weekPRs = prs.filter((p) => p.created_at >= sinceIso && !p.user.login.endsWith('[bot]'));
const mergedThisWeek = prs.filter((p) => p.merged_at && p.merged_at >= sinceIso);
const closedUnmerged = prs.filter((p) => !p.merged_at && p.closed_at && p.closed_at >= sinceIso);
const firstPR = new Map();
for (const p of [...prs].reverse()) if (!firstPR.has(p.user.login)) firstPR.set(p.user.login, p);
const newcomers = [...firstPR.values()].filter((p) => p.created_at >= sinceIso && p.user.type !== 'Bot' && !p.user.login.endsWith('[bot]') && !['OWNER', 'MEMBER', 'COLLABORATOR'].includes(p.author_association));

const issues = (await gh.all(`/repos/${REPO}/issues?state=all&since=${sinceIso}&sort=updated`, 600)).filter((i) => !i.pull_request);
const openedIssues = issues.filter((i) => i.created_at >= sinceIso && !(i.labels || []).some((l) => l.name === LABEL));
const discussions = issues
  .filter((i) => i.state === 'open' && i.comments > 0 && !(i.labels || []).some((l) => l.name === LABEL))
  .sort((a, b) => b.comments - a.comments)
  .slice(0, 5);
// Open, unassigned good first issues, minus "Write an entry" requests whose entry now exists.
const slugOf = (t) => t.replace(/^[^:]*:\s*/, '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-');
const goodFirst = (await gh.all(`/repos/${REPO}/issues?state=open&labels=${encodeURIComponent('good first issue')}&sort=created&direction=desc`, 100))
  .filter((i) => !i.pull_request && !(i.assignees || []).length && !(/^Write an entry:/i.test(i.title) && entries.has(slugOf(i.title))))
  .slice(0, 5);

// --- Write it -----------------------------------------------------------------------
const link = (slug) => `[${title(slug)}](${SITE}entries/${slug}/)`;
const section = (heading, lines, empty) => `### ${heading}\n\n${lines.length ? lines.join('\n') : `_${empty}_`}\n`;
const newEntries = live(adds.entries);
const body = `${plural(newEntries.length, 'new entry', 'new entries')}, ${plural(live(adds.demos).length, 'demo')}, ${plural(live(adds.translations).length, 'translation')} and ${plural(adds.paths.length, 'learning path')} this week. ${plural(weekPRs.length, 'pull request')} opened, ${mergedThisWeek.length} merged, ${plural(newcomers.length, 'new contributor')}.

${section('New entries', capped(newEntries.map((e) => `- ${link(e.slug)}: ${entries.get(e.slug).meta.summary}`)), 'No new entries this week. The wanted list is below.')}
${section('New demos and translations', capped([...live(adds.demos).map((d) => `- ▶ ${link(d.slug)}${d.file === 'demo.js' ? '' : `: \`${d.file}\``}`), ...live(adds.translations).map((t) => `- 🌐 ${link(t.slug)} in \`${t.lang}\``)]), 'None this week.')}
${adds.paths.length ? section('New learning paths', adds.paths.map((p) => `- [${paths.find((x) => x.slug === p.slug)?.title || p.slug}](${SITE}paths/${p.slug}/)`), '') : ''}
${section('Welcome', newcomers.map((p) => `- [${p.user.login}](https://github.com/${p.user.login}), with #${p.number}`), 'No first-time contributors this week.')}
### By the numbers

| | This week |
|---|---|
| Pull requests opened | ${weekPRs.length} |
| Merged | ${mergedThisWeek.length} |
| Closed without merging | ${closedUnmerged.length} |
| Issues opened | ${openedIssues.length} |
| Entries in total | ${entries.size} |

${section('Most active discussions', discussions.map((i) => `- #${i.number} ${i.title} (${plural(i.comments, 'comment')})`), 'Quiet week. The RFCs could use your opinion.')}
${section('Up for grabs', goodFirst.map((i) => `- #${i.number} ${i.title}`), 'Nothing labelled right now; see the wanted page.')}
---

[Read the encyclopedia](${SITE}) · [Learning paths](${SITE}paths/) · [What's wanted](${SITE}wanted/) · [Contributors](${SITE}contributors/) · [How to contribute](https://github.com/${REPO}/blob/main/CONTRIBUTING.md)

<sub>Posted automatically every Monday by \`scripts/digest.mjs\`.</sub>
`;
const issueTitle = `This week in Encyclopedia Automatica: ${range}`;

if (DRY) {
  console.log(`# ${issueTitle}\n\n${body}`);
  process.exit(0);
}

// Label, post, and close last week's.
try {
  await gh.post(`/repos/${REPO}/labels`, { name: LABEL, color: 'f2e3c9', description: 'The weekly "This week in Encyclopedia Automatica" issue' });
} catch {}
const previous = (await gh.all(`/repos/${REPO}/issues?state=open&labels=${LABEL}`, 50)).filter((i) => !i.pull_request);
const created = await gh.post(`/repos/${REPO}/issues`, { title: issueTitle, body, labels: [LABEL] });
for (const old of previous) {
  await gh.post(`/repos/${REPO}/issues/${old.number}/comments`, { body: `Next week's digest is #${created.number}.` });
  await gh.patch(`/repos/${REPO}/issues/${old.number}`, { state: 'closed', state_reason: 'completed' });
}
console.log(`Posted #${created.number}: ${issueTitle}`);
