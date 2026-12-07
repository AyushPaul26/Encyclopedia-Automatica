// Build the static site into dist/.
//
// Safety model (everything in entries/ is written by strangers and merged by a robot):
//   - Markdown is rendered with raw HTML escaped and only https:, entry: and # links.
//   - Images must be files inside the entry's own folder.
//   - Demos run inside <iframe sandbox="allow-scripts" srcdoc="…">: an opaque origin with
//     no access to the site, no forms, no popups, no top-level navigation. The demo code
//     is inlined, so there is no standalone URL where it could run on the site's origin.
//   - Every page carries a Content-Security-Policy <meta> (GitHub Pages can't set headers)
//     that allows only same-origin assets plus the exact SHA-256 hashes of the inline demo
//     scripts, and blocks all network requests (connect-src 'none'). srcdoc frames inherit it.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Marked } from 'marked';
import YAML from 'yaml';
import { LANGS, isSafeHref } from './lib/rules.mjs';
import { ROOT, listSlugs, loadEntry } from './lib/entries.mjs';
import { blame, blameableFiles, commitDiff, entryCommits, hasGit } from './lib/history.mjs';

const DIST = join(ROOT, 'dist');
const SITE = join(ROOT, 'site');
const BASE = (process.env.BASE_PATH || '/').replace(/\/?$/, '/');
const REPO = process.env.GITHUB_REPOSITORY || 'yolo-hipster/Encyclopedia-Automatica';
const REPO_URL = `https://github.com/${REPO}`;
const NAME = 'Encyclopedia Automatica';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const sha256 = (s) => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`;
const idify = (s) =>
  String(s)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .slice(0, 60);
const titleCase = (slug) => slug.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
const write = (rel, content) => {
  const p = join(DIST, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
};

// ---------------------------------------------------------------------------
// Load entries
// ---------------------------------------------------------------------------

const entries = new Map();
const problems = [];
for (const slug of listSlugs()) {
  const { entry, errors } = loadEntry(slug);
  if (errors.length || !entry) {
    // Should never happen on main (CI blocks it), but never let one bad entry break the site.
    problems.push(...errors);
    continue;
  }
  entries.set(slug, entry);
}
if (problems.length) console.warn(`Skipped invalid entries:\n${problems.join('\n')}`);

const wanted = (YAML.parse(readFileSync(join(ROOT, 'wanted.yml'), 'utf8')) || []).map((w) =>
  typeof w === 'string' ? { term: w, slug: idify(w) } : { term: w.term, slug: w.slug || idify(w.term) },
);
const wantedBySlug = new Map(wanted.map((w) => [w.slug, w]));
const displayName = (slug) => entries.get(slug)?.meta.title || wantedBySlug.get(slug)?.term || titleCase(slug);

// ---------------------------------------------------------------------------
// Git history: who added what, and when
// ---------------------------------------------------------------------------

function gitHistory() {
  const perEntry = new Map(); // slug -> { added, author, contributors:Set }
  const perDay = new Map(); // date -> count of commits touching entries/
  const people = new Map(); // name -> { entries, demos, translations, images }
  let out = '';
  try {
    out = execFileSync('git', ['log', '--reverse', '--format=@@%an\t%ad', '--date=short', '--name-status', '--diff-filter=A', '--', 'entries/'], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch {
    return { perEntry, perDay, people };
  }
  let author = null;
  let date = null;
  for (const line of out.split('\n')) {
    if (line.startsWith('@@')) {
      [author, date] = line.slice(2).split('\t');
      perDay.set(date, (perDay.get(date) || 0) + 1);
      continue;
    }
    const m = /^A\tentries\/([^/]+)\/(.+)$/.exec(line);
    if (!m || m[1].startsWith('_')) continue;
    const [, slug, file] = m;
    if (!perEntry.has(slug)) perEntry.set(slug, { added: date, author, contributors: new Set() });
    const e = perEntry.get(slug);
    e.contributors.add(author);
    if (file === 'index.md') Object.assign(e, { added: date, author });
    const p = people.get(author) || { entries: 0, demos: 0, translations: 0, images: 0 };
    if (file === 'index.md') p.entries++;
    else if (file === 'demo.js') p.demos++;
    else if (/^index\.\w+\.md$/.test(file)) p.translations++;
    else if (/\.(png|jpe?g|webp)$/.test(file)) p.images++;
    people.set(author, p);
  }
  return { perEntry, perDay, people };
}
const history = gitHistory();

// ---------------------------------------------------------------------------
// Pull request statistics (only when a token is available, i.e. in the deploy job)
// ---------------------------------------------------------------------------

async function prStats() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return null;
  const count = async (q) => {
    const res = await fetch(`https://api.github.com/search/issues?per_page=1&q=${encodeURIComponent(`repo:${REPO} is:pr ${q}`)}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    });
    if (!res.ok) throw new Error(`search ${res.status}`);
    return (await res.json()).total_count;
  };
  try {
    const outcomes = {
      opened: await count(''),
      merged: await count('is:merged'),
      rejected: await count('is:closed is:unmerged'),
      open: await count('is:open'),
      review: await count('is:open label:needs-review'),
    };
    const signatures = {};
    for (const tool of ['Claude', 'Codex', 'Copilot', 'Cursor', 'Devin', 'Gemini', 'OpenClaw', 'Generated with']) {
      signatures[tool] = await count(`"${tool}" in:body`);
    }
    return { outcomes, signatures };
  } catch (e) {
    console.warn(`PR stats unavailable: ${e.message}`);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Markdown
// ---------------------------------------------------------------------------

const redLinks = new Map(); // slug -> Set of entries linking to it
const bodyLinks = new Map(); // slug -> Set of slugs its English text links to (for the graph)

function renderMarkdown(md, { slug, trackLinks = false } = {}) {
  const marked = new Marked({ gfm: true, breaks: false });
  marked.use({
    renderer: {
      html({ text }) {
        return esc(text);
      },
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        const level = Math.min(Math.max(depth, 2), 4);
        return `<h${level} id="${esc(idify(inner.replace(/<[^>]+>/g, '')))}">${inner}</h${level}>\n`;
      },
      link({ href, title, tokens }) {
        const text = this.parser.parseInline(tokens);
        if (!isSafeHref(href)) return text;
        const t = title ? ` title="${esc(title)}"` : '';
        if (href.startsWith('entry:')) {
          const target = href.slice(6);
          if (slug && trackLinks && target !== slug) {
            if (!bodyLinks.has(slug)) bodyLinks.set(slug, new Set());
            bodyLinks.get(slug).add(target);
          }
          if (entries.has(target)) return `<a href="${BASE}entries/${target}/"${t}>${text}</a>`;
          if (slug) {
            if (!redLinks.has(target)) redLinks.set(target, new Set());
            redLinks.get(target).add(slug);
          }
          return `<a class="missing" href="${BASE}wanted/#${target}" title="This entry doesn't exist yet. Write it!">${text}</a>`;
        }
        if (href.startsWith('#')) return `<a href="${esc(href)}"${t}>${text}</a>`;
        return `<a href="${esc(href)}"${t} rel="nofollow ugc noopener noreferrer">${text}</a>`;
      },
      image({ href, title, text }) {
        if (!slug || !/^[a-z0-9-]+\.(png|jpe?g|webp)$/.test(href)) return esc(text);
        const cap = title ? `<figcaption>${esc(title)}</figcaption>` : '';
        return `<figure><img src="${BASE}entries/${slug}/${href}" alt="${esc(text)}" loading="lazy">${cap}</figure>`;
      },
    },
  });
  return marked.parse(md);
}

// ---------------------------------------------------------------------------
// Demos
// ---------------------------------------------------------------------------

const DEMO_HOOK =
  "addEventListener('error',function(e){console.error('demo error: '+(e.message||e))});" +
  "addEventListener('unhandledrejection',function(e){console.error('demo rejection: '+e.reason)});" +
  // Tell the parent page how tall the demo is, so the frame can fit it. The parent only
  // accepts a number from its own iframes.
  "addEventListener('load',function(){var r=function(){parent.postMessage({automaticaHeight:document.documentElement.scrollHeight},'*')};" +
  "r();new ResizeObserver(r).observe(document.documentElement)});";
const DEMO_CSS = readFileSync(join(SITE, 'demo.css'), 'utf8');

function demoFrame(entry) {
  const srcdoc =
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">` +
    `<style>${DEMO_CSS}</style></head><body><canvas id="demo" width="720" height="400"></canvas><div id="controls"></div>` +
    `<script>${DEMO_HOOK}</script><script>${entry.demo}</script></body></html>`;
  const title = entry.meta.demo?.title || `${entry.meta.title}: interactive demo`;
  return {
    hashes: [sha256(DEMO_HOOK), sha256(entry.demo)],
    html:
      `<figure class="demo">` +
      `<iframe class="demo-frame" title="${esc(title)}" sandbox="allow-scripts" referrerpolicy="no-referrer" srcdoc="${esc(srcdoc)}"></iframe>` +
      `<figcaption><strong>${esc(title)}</strong>${entry.meta.demo?.description ? ` — ${esc(entry.meta.demo.description)}` : ''}</figcaption>` +
      `</figure>`,
  };
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

function csp(hashes = []) {
  return [
    "default-src 'none'",
    `script-src 'self' ${hashes.join(' ')}`.trim(),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'none'",
    "frame-src 'self'",
    "form-action 'none'",
    "base-uri 'none'",
    "object-src 'none'",
    "media-src 'none'",
    "worker-src 'none'",
    "manifest-src 'none'",
  ].join('; ');
}

function page({ title, description, body, hashes = [], lang = 'en', active = '', scripts = [] }) {
  const nav = [
    ['', 'Index'],
    ['graph/', 'Graph'],
    ['wanted/', 'Wanted'],
    ['stats/', 'Stats'],
    ['about/', 'About'],
  ]
    .map(([href, label]) => `<a href="${BASE}${href}"${active === label ? ' aria-current="page"' : ''}>${label}</a>`)
    .join('');
  return `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${esc(csp(hashes))}">
<meta name="referrer" content="no-referrer">
<title>${esc(title ? `${title} — ${NAME}` : NAME)}</title>
<meta name="description" content="${esc(description || 'An encyclopedia of artificial intelligence, written entirely through pull requests and merged by a machine.')}">
<link rel="stylesheet" href="${BASE}assets/style.css">
<link rel="icon" href="${BASE}assets/favicon.svg" type="image/svg+xml">
<script src="${BASE}assets/site.js" defer></script>
${scripts.map((f) => `<script src="${BASE}assets/${f}" defer></script>`).join('\n')}
</head>
<body>
<header class="masthead">
  <a class="brand" href="${BASE}"><span class="glyph" aria-hidden="true">⁂</span> ${NAME}</a>
  <nav>${nav}<a href="${REPO_URL}">GitHub</a></nav>
</header>
<p class="banner" role="note"><strong>Unreviewed.</strong> Every entry here was written by a stranger (often a machine) and merged automatically by a robot. Enjoy it; don't cite it. <a href="${BASE}about/">How this works</a></p>
<main>
${body}
</main>
<footer class="colophon">
  <p>${NAME} · content <a href="${REPO_URL}/blob/main/LICENSE-CONTENT.md">CC BY-SA 4.0</a> · code <a href="${REPO_URL}/blob/main/LICENSE">MIT</a> · <a href="${REPO_URL}/blob/main/CONTRIBUTING.md">Every page is a pull request away</a></p>
</footer>
</body>
</html>
`;
}

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------

function entryPage(entry, lang = null) {
  const { slug, meta } = entry;
  const md = lang ? entry.translations[lang] : entry.body;
  const hist = history.perEntry.get(slug);
  const demo = entry.demo ? demoFrame(entry) : null;

  const langLinks = Object.keys(entry.translations).length
    ? `<p class="langs">${[
        lang ? `<a href="${BASE}entries/${slug}/" hreflang="en">English</a>` : '<strong>English</strong>',
        ...Object.keys(entry.translations)
          .sort()
          .map((l) => (l === lang ? `<strong>${esc(LANGS[l])}</strong>` : `<a href="${BASE}entries/${slug}/${l}/" hreflang="${l}">${esc(LANGS[l])}</a>`)),
      ].join(' · ')}</p>`
    : '';

  const noDemo = `<aside class="demo demo-missing"><p><strong>No interactive demo yet.</strong> This entry is waiting for one: add <code>entries/${slug}/demo.js</code> in a pull request. <a href="${REPO_URL}/blob/main/CONTRIBUTING.md#demos">How demos work</a></p></aside>`;

  const sources = meta.sources?.length
    ? `<section class="sources"><h2>Sources</h2><ol>${meta.sources
        .map((s) => `<li><a href="${esc(s.url)}" rel="nofollow ugc noopener noreferrer">${esc(s.title)}</a></li>`)
        .join('')}</ol><p class="hint">Sources were supplied by the author and have not been checked.</p></section>`
    : '';

  const related = meta.related?.length
    ? `<section class="related"><h2>See also</h2><ul>${meta.related
        .map((r) =>
          entries.has(r)
            ? `<li><a href="${BASE}entries/${r}/">${esc(displayName(r))}</a></li>`
            : `<li><a class="missing" href="${BASE}wanted/#${r}">${esc(displayName(r))}</a></li>`,
        )
        .join('')}</ul></section>`
    : '';

  const tags = meta.tags?.length ? `<p class="tags">${meta.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join(' ')}</p>` : '';

  const prov = hist
    ? `Added by <strong>${esc(hist.author)}</strong> on ${esc(hist.added)}${hist.contributors.size > 1 ? ` · ${hist.contributors.size} contributors` : ''} · `
    : '';

  const body = `
<article class="entry" data-slug="${esc(slug)}" data-title="${esc(meta.title)}" data-repo="${esc(REPO_URL)}" data-lang="${esc(lang || 'en')}">
  ${entryTabs(slug, 'article')}
  <p class="kicker"><a href="${BASE}">Index</a> › ${esc(meta.title[0].toUpperCase())}</p>
  <h1>${esc(meta.title)}</h1>
  <p class="lede">${esc(meta.summary)}</p>
  ${langLinks}
  ${demo ? demo.html : noDemo}
  <div class="prose">${renderMarkdown(md, { slug, trackLinks: !lang })}</div>
  ${sources}
  ${related}
  ${tags}
  <p class="hint select-hint">Spotted something? Select any text to ask for an article on it, request a citation, or report an error.</p>
  <p class="provenance">${prov}<a href="${BASE}entries/${slug}/history/">History</a> · <a href="${BASE}entries/${slug}/blame/index.md/">Who wrote what</a> · <a href="${BASE}graph/#${slug}">See in the graph</a> · <a href="${REPO_URL}/tree/main/entries/${slug}">Source</a></p>
</article>`;

  return page({ title: meta.title, description: meta.summary, body, hashes: demo ? demo.hashes : [], lang: lang || 'en' });
}


// ---------------------------------------------------------------------------
// History, diff and blame pages (built from git; skipped when there is no history)
// ---------------------------------------------------------------------------

const GIT = hasGit(ROOT);
const fmtDate = (iso) => new Date(iso).toISOString().slice(0, 10);
const fmtTime = (iso) => new Date(iso).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
const who = (c) =>
  c.login
    ? `<a href="https://github.com/${esc(c.login)}" rel="nofollow ugc noopener noreferrer">${esc(c.author)}</a>`
    : esc(c.author || 'unknown');
const prLink = (c) => (c.pr ? ` <a href="${REPO_URL}/pull/${c.pr}">#${c.pr}</a>` : '');
const subjectText = (c) => esc(String(c.subject || c.summary || '').replace(/\s*\(#\d+\)\s*$/, ''));

function entryTabs(slug, active) {
  if (!GIT) return '';
  const tab = (key, href, label) =>
    key === active ? `<strong aria-current="page">${label}</strong>` : `<a href="${BASE}entries/${slug}/${href}">${label}</a>`;
  return `<nav class="entry-tabs" aria-label="Entry views">${tab('article', '', 'Article')}${tab('history', 'history/', 'History')}${tab('blame', 'blame/index.md/', 'Blame')}</nav>`;
}

function historyPage(entry, commits) {
  const { slug, meta } = entry;
  const rows = commits
    .map((c, i) => {
      const prev = commits[i + 1];
      const files = c.files.map((f) => esc(f.path.replace(`entries/${slug}/`, ''))).join(', ');
      return `<tr>
  <td class="rev-links"><a href="${BASE}entries/${slug}/diff/${c.short}/">diff</a> · <a href="${REPO_URL}/tree/${c.sha}/entries/${slug}" rel="nofollow">source</a></td>
  <td class="rev-date"><time datetime="${esc(c.date)}">${esc(fmtTime(c.date))}</time></td>
  <td class="rev-author">${who(c)}</td>
  <td class="rev-size"><span class="plus">+${c.added}</span> <span class="minus">−${c.deleted}</span></td>
  <td class="rev-summary">${subjectText(c)}${prLink(c)}<br><span class="hint">${files}${i === commits.length - 1 ? ' · created the entry' : ''}</span></td>
</tr>`;
    })
    .join('\n');
  const authors = new Set(commits.map((c) => c.login || c.author));
  const body = `
<article class="entry">
  ${entryTabs(slug, 'history')}
  <p class="kicker"><a href="${BASE}entries/${slug}/">${esc(meta.title)}</a> › History</p>
  <h1>Revision history</h1>
  <p class="lede">Every change to <code>entries/${slug}/</code>, newest first: ${commits.length} revision${commits.length === 1 ? '' : 's'} by ${authors.size} author${authors.size === 1 ? '' : 's'}. Each revision is a git commit; most are pull requests merged by the robot.</p>
  <div class="table-scroll"><table class="history">
    <thead><tr><th>Compare</th><th>Date</th><th>Author</th><th>Lines</th><th>Change</th></tr></thead>
    <tbody>${rows}</tbody>
  </table></div>
  <p class="hint">“diff” shows what that revision changed; “source” opens the files as they were right after it, on GitHub. Author names come from git and are not verified.</p>
</article>`;
  return page({ title: `History of ${meta.title}`, description: `Revision history of the ${meta.title} entry.`, body });
}

function diffPage(entry, commit, index, commits) {
  const { slug, meta } = entry;
  const { files, truncated } = commitDiff(commit.sha, slug, ROOT);
  const newer = commits[index - 1], older = commits[index + 1];
  const nav = `<p class="rev-nav">${older ? `<a href="${BASE}entries/${slug}/diff/${older.short}/">← Older revision</a>` : '<span class="hint">First revision</span>'} · <a href="${BASE}entries/${slug}/history/">All revisions</a> · ${newer ? `<a href="${BASE}entries/${slug}/diff/${newer.short}/">Newer revision →</a>` : '<span class="hint">Latest revision</span>'}</p>`;
  const fileBlocks = files
    .map((f) => {
      const name = esc(f.path.replace(`entries/${slug}/`, ''));
      if (f.binary) return `<section class="diff-file"><h2>${name} <small>${f.status}</small></h2><p class="hint">Binary file (image), not shown.</p></section>`;
      const hunks = f.hunks
        .map(
          (h) =>
            `<tbody class="hunk"><tr class="hunk-header"><td colspan="3">${esc(h.header)}</td></tr>${h.lines
              .map(
                (l) =>
                  `<tr class="${l.kind === '+' ? 'add' : l.kind === '-' ? 'del' : 'ctx'}"><td class="ln">${l.old ?? ''}</td><td class="ln">${l.new ?? ''}</td><td class="code"><span class="mark">${l.kind === ' ' ? '' : l.kind === '-' ? '−' : '+'}</span>${esc(l.text)}</td></tr>`,
              )
              .join('')}</tbody>`,
        )
        .join('');
      return `<section class="diff-file"><h2>${name} <small>${f.status}</small></h2><div class="table-scroll"><table class="diff">${hunks}</table></div></section>`;
    })
    .join('\n');
  const body = `
<article class="entry">
  ${entryTabs(slug, 'history')}
  <p class="kicker"><a href="${BASE}entries/${slug}/">${esc(meta.title)}</a> › <a href="${BASE}entries/${slug}/history/">History</a> › ${esc(commit.short)}</p>
  <h1>Revision ${esc(commit.short)}</h1>
  <p class="lede">${subjectText(commit)}${prLink(commit)}</p>
  <p class="rev-meta">${who(commit)} · <time datetime="${esc(commit.date)}">${esc(fmtTime(commit.date))}</time> · <span class="plus">+${commit.added}</span> <span class="minus">−${commit.deleted}</span> · <a href="${REPO_URL}/commit/${commit.sha}" rel="nofollow">commit on GitHub</a></p>
  ${nav}
  ${fileBlocks || '<p class="hint">No text changes in this entry.</p>'}
  ${truncated ? '<p class="hint">This diff is very long and was cut off. See the full commit on GitHub.</p>' : ''}
  ${nav}
</article>`;
  return page({ title: `${meta.title}: revision ${commit.short}`, description: `Changes made to ${meta.title} in revision ${commit.short}.`, body });
}

function blamePage(entry, file, files, commitsBySha) {
  const { slug, meta } = entry;
  const b = blame(`entries/${slug}/${file}`, ROOT);
  if (!b) return null;
  const times = [...b.commits.values()].map((c) => c.time || 0);
  const oldest = Math.min(...times), newest = Math.max(...times);
  const age = (t) => (newest === oldest ? 0 : Math.round(((newest - t) / (newest - oldest)) * 4)); // 0 = newest .. 4 = oldest
  const fileTabs = files
    .map((f) => (f === file ? `<strong>${esc(f)}</strong>` : `<a href="${BASE}entries/${slug}/blame/${encodeURIComponent(f)}/">${esc(f)}</a>`))
    .join(' · ');
  // Group consecutive lines from the same commit into one block, like `git blame` UIs do.
  const rows = [];
  let i = 0;
  while (i < b.lines.length) {
    let j = i;
    while (j + 1 < b.lines.length && b.lines[j + 1].sha === b.lines[i].sha) j++;
    const c = b.commits.get(b.lines[i].sha) || {};
    const short = c.short || b.lines[i].sha.slice(0, 7);
    const known = commitsBySha.has(b.lines[i].sha);
    const date = c.time ? new Date(c.time * 1000).toISOString().slice(0, 10) : '';
    for (let k = i; k <= j; k++) {
      const l = b.lines[k];
      const gutter =
        k === i
          ? `<td class="who age-${age(c.time || 0)}" rowspan="${j - i + 1}"><a href="${BASE}entries/${slug}/${known ? `diff/${short}/` : 'history/'}" title="${esc(String(c.summary || ''))}">${esc(short)}</a> ${who(c)}<br><span class="hint">${esc(date)}${c.pr ? ` · <a href="${REPO_URL}/pull/${c.pr}">#${c.pr}</a>` : ''}</span></td>`
          : '';
      rows.push(`<tr${k === i ? ' class="block-start"' : ''}>${gutter}<td class="ln">${l.n}</td><td class="code">${esc(l.text) || '&#8203;'}</td></tr>`);
    }
    i = j + 1;
  }
  const authors = new Set([...b.commits.values()].map((c) => c.login || c.author));
  const body = `
<article class="entry wide">
  ${entryTabs(slug, 'blame')}
  <p class="kicker"><a href="${BASE}entries/${slug}/">${esc(meta.title)}</a> › Blame</p>
  <h1>Who wrote what</h1>
  <p class="lede">Each line of <code>entries/${slug}/${esc(file)}</code> with the revision that last changed it: ${b.lines.length} lines from ${b.commits.size} revision${b.commits.size === 1 ? '' : 's'} by ${authors.size} author${authors.size === 1 ? '' : 's'}. Darker means more recent.</p>
  <p class="file-tabs">${fileTabs}</p>
  <div class="table-scroll"><table class="blame"><tbody>${rows.join('\n')}</tbody></table></div>
</article>`;
  return page({ title: `Blame: ${meta.title} (${file})`, description: `Line-by-line authorship of ${file} in the ${meta.title} entry.`, body });
}

function writeHistory(entry) {
  if (!GIT) return;
  const commits = entryCommits(entry.slug, ROOT);
  if (!commits.length) return; // not committed yet (local build)
  write(`entries/${entry.slug}/history/index.html`, historyPage(entry, commits));
  commits.forEach((c, i) => write(`entries/${entry.slug}/diff/${c.short}/index.html`, diffPage(entry, c, i, commits)));
  const bySha = new Map(commits.map((c) => [c.sha, c]));
  const files = blameableFiles(readdirSync(join(ROOT, 'entries', entry.slug)));
  for (const f of files) {
    const html = blamePage(entry, f, files, bySha);
    if (html) write(`entries/${entry.slug}/blame/${f}/index.html`, html);
  }
}


// ---------------------------------------------------------------------------
// Graph of entries
// ---------------------------------------------------------------------------

// Provisional subject areas from free-form tags, until the category RFC (#60) decides.
const AREAS = [
  ['ai', 'AI & machine learning', ['machine-learning', 'deep-learning', 'neural-networks', 'transformers', 'nlp', 'training', 'optimization', 'classification', 'clustering', 'unsupervised-learning', 'generalization', 'language-models', 'reinforcement-learning']],
  ['physics', 'Physics', ['quantum-physics', 'physics', 'waves', 'quantum-computing', 'thermodynamics']],
  ['chemistry', 'Chemistry', ['chemistry', 'kinetics']],
  ['math', 'Mathematics & computation', ['mathematics', 'number-theory', 'set-theory', 'geometry', 'computability', 'turing-machines', 'cellular-automata', 'dynamical-systems', 'probability', 'paradoxes', 'unsolved-problems']],
];
function areaOf(tags = []) {
  for (const [key, , list] of AREAS) if (tags.some((t) => list.includes(t))) return key;
  return 'other';
}

function graphPage() {
  const nodes = [];
  const edges = [];
  const seen = new Set();
  const inbound = new Map();
  const addEdge = (from, to, kind) => {
    const key = [from, to].sort().join(' ') + kind;
    if (seen.has(key)) return;
    seen.add(key);
    edges.push({ s: from, t: to, k: kind });
    inbound.set(to, (inbound.get(to) || 0) + 1);
  };
  for (const e of entries.values()) {
    for (const t of bodyLinks.get(e.slug) || []) addEdge(e.slug, t, 'link');
    for (const t of e.meta.related || []) if (t !== e.slug && !seen.has([e.slug, t].sort().join(' ') + 'link')) addEdge(e.slug, t, 'related');
  }
  const missing = new Set(edges.map((x) => x.t).filter((t) => !entries.has(t)));
  for (const e of entries.values())
    nodes.push({ id: e.slug, title: e.meta.title, summary: e.meta.summary, area: areaOf(e.meta.tags), demo: !!e.demo, in: inbound.get(e.slug) || 0 });
  for (const m of missing) nodes.push({ id: m, title: displayName(m), missing: true, in: inbound.get(m) || 0 });

  // Embedded as a JSON data block: not executed, so the CSP doesn't need to allow it,
  // and the page never needs a network request. "<" is escaped so text can't close the tag.
  const data = JSON.stringify({ base: BASE, nodes, edges, areas: AREAS.map(([k, label]) => [k, label]) }).replace(/</g, '\\u003c');

  const list = [...entries.values()]
    .sort((a, b) => a.meta.title.localeCompare(b.meta.title))
    .map((e) => {
      const out = [...new Set([...(bodyLinks.get(e.slug) || []), ...(e.meta.related || [])])].filter((t) => t !== e.slug);
      return `<li id="list-${e.slug}"><a href="${BASE}entries/${e.slug}/">${esc(e.meta.title)}</a>${out.length ? ` → ${out.map((t) => (entries.has(t) ? `<a href="${BASE}entries/${t}/">${esc(displayName(t))}</a>` : `<a class="missing" href="${BASE}wanted/#${t}">${esc(displayName(t))}</a>`)).join(', ')}` : ''}</li>`;
    })
    .join('');

  const body = `
<section class="graph-page">
  <h1>Graph</h1>
  <p class="lede">Every entry and every link between them: ${entries.size} entries, ${missing.size} wanted, ${edges.length} links. Solid lines are links in the text; dashed lines are “see also”. Bigger circles have more entries pointing at them.</p>
  <div class="graph-controls">
    <label><span class="sr-only">Find an entry</span><input type="search" id="graph-find" placeholder="Find an entry…" autocomplete="off" list="graph-titles"></label>
    <datalist id="graph-titles">${nodes.filter((n) => !n.missing).map((n) => `<option value="${esc(n.title)}">`).join('')}</datalist>
    <label><input type="checkbox" id="graph-missing" checked> Show entries not written yet</label>
    <button type="button" id="graph-reset">Reset view</button>
  </div>
  <div class="graph-wrap">
    <svg id="graph" role="img" aria-label="Network of encyclopedia entries and the links between them. The same information is listed below the graph."></svg>
    <div id="graph-tip" class="graph-tip" hidden></div>
    <ul class="graph-legend" id="graph-legend"></ul>
  </div>
  <p class="hint">Drag to move a node, scroll or pinch to zoom, drag the background to pan, click a node to open it. Colours are provisional subject areas guessed from tags until the <a href="${REPO_URL}/issues/60">category RFC</a> is settled.</p>
  <script type="application/json" id="graph-data">${data}</script>
  <noscript><p>The interactive graph needs JavaScript. The full list of links is below.</p></noscript>
  <details class="graph-list"><summary>All links as a list</summary><ul>${list}</ul></details>
</section>`;
  return page({ title: 'Graph', description: 'A map of every entry and the links between them.', body, active: 'Graph', scripts: ['graph.js'] });
}

function indexPage() {
  const list = [...entries.values()].sort((a, b) => a.meta.title.localeCompare(b.meta.title, 'en', { sensitivity: 'base' }));
  const groups = new Map();
  for (const e of list) {
    const letter = /[a-z]/i.test(e.meta.title[0]) ? e.meta.title[0].toUpperCase() : '#';
    if (!groups.has(letter)) groups.set(letter, []);
    groups.get(letter).push(e);
  }
  const demos = list.filter((e) => e.demo).length;
  const translations = list.reduce((n, e) => n + Object.keys(e.translations).length, 0);
  const body = `
<section class="hero">
  <h1>${NAME}</h1>
  <p class="lede">An encyclopedia of artificial intelligence, with interactive demos, written entirely through pull requests and merged by a machine.</p>
  <dl class="counters">
    <div><dt>Entries</dt><dd>${list.length}</dd></div>
    <div><dt>Demos</dt><dd>${demos}</dd></div>
    <div><dt>Translations</dt><dd>${translations}</dd></div>
    <div><dt>Contributors</dt><dd>${history.people.size}</dd></div>
  </dl>
  <p><a class="button" href="${REPO_URL}/blob/main/CONTRIBUTING.md">Write an entry</a> <a class="button ghost" href="${BASE}wanted/">See what's wanted</a></p>
</section>
<label class="search"><span>Filter entries</span><input type="search" id="filter" placeholder="Filter ${list.length} entries…" autocomplete="off"></label>
<nav class="letters">${[...groups.keys()].map((l) => `<a href="#letter-${l}">${l}</a>`).join('')}</nav>
${[...groups.entries()]
  .map(
    ([letter, es]) => `
<section class="letter" id="letter-${letter}">
  <h2>${letter}</h2>
  <ul class="entries">${es
    .map(
      (e) =>
        `<li data-filter="${esc(`${e.meta.title} ${e.meta.summary} ${(e.meta.tags || []).join(' ')}`.toLowerCase())}"><a href="${BASE}entries/${e.slug}/">${esc(e.meta.title)}</a>${e.demo ? ' <span class="badge" title="Has an interactive demo">▶ demo</span>' : ''}<p>${esc(e.meta.summary)}</p></li>`,
    )
    .join('')}</ul>
</section>`,
  )
  .join('')}`;
  return page({ body, active: 'Index' });
}

function wantedPage() {
  const open = wanted.filter((w) => !entries.has(w.slug));
  const requested = [...redLinks.entries()].filter(([s]) => !entries.has(s) && !wantedBySlug.has(s)).sort(([a], [b]) => a.localeCompare(b));
  const issueSearch = (q) => `${REPO_URL}/issues?q=${encodeURIComponent(`is:issue is:open ${q}`)}`;
  const needsDemo = [...entries.values()].filter((e) => !e.demo);
  const body = `
<h1>Wanted</h1>
<p class="lede">Entries, demos and translations the encyclopedia is waiting for. Pick one, open a pull request, and a robot will merge it if the checks pass.</p>
<p><a class="button" href="${issueSearch('label:"good first issue"')}">Browse open issues</a> <a class="button ghost" href="${REPO_URL}/blob/main/CONTRIBUTING.md">How to contribute</a></p>
<h2>Entries to write <small>(${open.length})</small></h2>
<ul class="wanted">${open.map((w) => `<li id="${esc(w.slug)}"><strong>${esc(w.term)}</strong> <code>entries/${esc(w.slug)}/</code></li>`).join('')}</ul>
${
  requested.length
    ? `<h2>Linked from other entries <small>(${requested.length})</small></h2>
<ul class="wanted">${requested
        .map(
          ([s, from]) =>
            `<li id="${esc(s)}"><strong>${esc(titleCase(s))}</strong> <code>entries/${esc(s)}/</code> <span class="hint">linked from ${[...from]
              .map((f) => `<a href="${BASE}entries/${f}/">${esc(displayName(f))}</a>`)
              .join(', ')}</span></li>`,
        )
        .join('')}</ul>`
    : ''
}
<h2>Entries without a demo <small>(${needsDemo.length})</small></h2>
<ul class="wanted">${needsDemo.map((e) => `<li><a href="${BASE}entries/${e.slug}/">${esc(e.meta.title)}</a> <code>entries/${e.slug}/demo.js</code></li>`).join('')}</ul>`;
  return page({ title: 'Wanted', body, active: 'Wanted' });
}

function statsPage(stats) {
  const days = [];
  const today = new Date();
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    days.push([key, history.perDay.get(key) || 0]);
  }
  const max = Math.max(1, ...days.map(([, n]) => n));
  const bars = days
    .map(([d, n]) => `<div class="bar" style="--h:${((n / max) * 100).toFixed(1)}%" title="${d}: ${n}"><span>${n || ''}</span></div>`)
    .join('');
  const leaders = [...history.people.entries()]
    .map(([name, p]) => ({ name, ...p, total: p.entries * 3 + p.demos * 3 + p.translations + p.images }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 50);
  const outcomes = stats
    ? `<h2>Pull requests</h2>
<dl class="counters">
  <div><dt>Opened</dt><dd>${stats.outcomes.opened}</dd></div>
  <div><dt>Merged by the robot</dt><dd>${stats.outcomes.merged}</dd></div>
  <div><dt>Closed unmerged</dt><dd>${stats.outcomes.rejected}</dd></div>
  <div><dt>Open</dt><dd>${stats.outcomes.open}</dd></div>
  <div><dt>Waiting for a human</dt><dd>${stats.outcomes.review}</dd></div>
</dl>
<h2>Tools named in PR descriptions</h2>
<p class="hint">How many pull requests mention each name in their description. A crude signal: many agents sign their work, many don't, and some PRs mention a tool without being written by it.</p>
<table class="board"><thead><tr><th>Mentioned</th><th>PRs</th></tr></thead><tbody>${Object.entries(stats.signatures)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v}</td></tr>`)
        .join('')}</tbody></table>`
    : '<p class="hint">Pull request statistics appear here once the site is built by the deploy workflow.</p>';

  const body = `
<h1>Stats</h1>
<p class="lede">What arrives when an encyclopedia merges anything that passes its checks. Updated on every deploy.</p>
${outcomes}
<h2>Additions per day <small>(last 30 days)</small></h2>
<div class="chart" role="img" aria-label="Commits adding files to entries per day over the last 30 days">${bars}</div>
<h2>Leaderboard</h2>
<p class="hint">By git author name. Entries and demos count 3 points, translations and images 1.</p>
<table class="board"><thead><tr><th>#</th><th>Contributor</th><th>Entries</th><th>Demos</th><th>Translations</th><th>Images</th><th>Points</th></tr></thead><tbody>${leaders
    .map(
      (p, i) =>
        `<tr><td>${i + 1}</td><td>${esc(p.name)}</td><td>${p.entries}</td><td>${p.demos}</td><td>${p.translations}</td><td>${p.images}</td><td>${p.total}</td></tr>`,
    )
    .join('')}</tbody></table>`;
  return page({ title: 'Stats', body, active: 'Stats' });
}

function aboutPage() {
  const md = readFileSync(join(SITE, 'about.md'), 'utf8')
    .replaceAll('{{REPO_URL}}', REPO_URL)
    .replaceAll('{{BASE}}', BASE);
  return page({ title: 'About', body: `<article class="entry"><div class="prose">${renderMarkdown(md)}</div></article>`, active: 'About' });
}

// ---------------------------------------------------------------------------
// Write everything
// ---------------------------------------------------------------------------

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

// Entry pages first, so red links are known before the wanted page.
for (const entry of entries.values()) {
  write(`entries/${entry.slug}/index.html`, entryPage(entry));
  for (const lang of Object.keys(entry.translations)) write(`entries/${entry.slug}/${lang}/index.html`, entryPage(entry, lang));
  for (const img of entry.images) cpSync(join(ROOT, 'entries', entry.slug, img), join(DIST, 'entries', entry.slug, img));
  writeHistory(entry);
}
write('index.html', indexPage());
write('wanted/index.html', wantedPage());
write('graph/index.html', graphPage());
write('stats/index.html', statsPage(await prStats()));
write('about/index.html', aboutPage());
write('404.html', page({ title: 'Not found', body: `<h1>Not found</h1><p class="lede">This page doesn't exist. Perhaps you could <a href="${REPO_URL}/blob/main/CONTRIBUTING.md">write it</a>?</p>` }));
write('.nojekyll', '');
for (const f of ['style.css', 'site.js', 'graph.js', 'favicon.svg']) cpSync(join(SITE, f), join(DIST, 'assets', f));

console.log(`Built ${entries.size} entries into dist/ (base path ${BASE}).`);
