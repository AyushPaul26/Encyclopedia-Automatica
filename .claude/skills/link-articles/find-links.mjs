#!/usr/bin/env node
// Find phrases in entries that should link to another entry (or to a wanted one).
//
//   node .claude/skills/link-articles/find-links.mjs            all entries
//   node .claude/skills/link-articles/find-links.mjs <slug> …   only these entries
//   add --json for machine-readable output
//
// Candidates come from every entry's title and slug, plus the terms in wanted.yml.
// For each entry it reports the FIRST unlinked mention of each candidate, skipping
// code, headings, existing links, and the entry's own name. It only suggests; a
// human or agent decides, because a matching phrase isn't always the same concept.

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';

const ROOT = process.cwd();
const ENTRIES = join(ROOT, 'entries');
const args = process.argv.slice(2);
const asJson = args.includes('--json');
const only = args.filter((a) => !a.startsWith('--'));

const slugs = readdirSync(ENTRIES, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('_') && existsSync(join(ENTRIES, d.name, 'index.md')))
  .map((d) => d.name);

const idify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').slice(0, 60);

// Candidate phrases -> target slug
const candidates = new Map();
const add = (phrase, slug, exists) => {
  const p = phrase.trim();
  if (p.length < 4) return;
  const key = p.toLowerCase();
  if (!candidates.has(key) || exists) candidates.set(key, { phrase: p, slug, exists });
};
for (const slug of slugs) {
  const meta = YAML.parse(readFileSync(join(ENTRIES, slug, 'meta.yml'), 'utf8')) || {};
  if (meta.title) {
    add(meta.title, slug, true);
    add(meta.title.replace(/\s*\(.*?\)\s*/g, ' '), slug, true); // "LoRA (Low-Rank Adaptation)" -> "LoRA"
  }
  add(slug.replace(/-/g, ' '), slug, true);
}
if (existsSync(join(ROOT, 'wanted.yml'))) {
  for (const w of YAML.parse(readFileSync(join(ROOT, 'wanted.yml'), 'utf8')) || []) {
    const term = typeof w === 'string' ? w : w.term;
    const slug = typeof w === 'string' ? idify(w) : w.slug || idify(w.term);
    add(term, slug, slugs.includes(slug));
    const inner = /\(([^)]+)\)/.exec(term)?.[1];
    if (inner) add(inner, slug, slugs.includes(slug));
    // "GAN (Generative …)" -> "GAN" is a useful alias; "Temperature (Sampling)" -> "Temperature" is not.
    const bare = term.replace(/\s*\(.*?\)\s*/g, ' ').trim();
    if (inner && /[A-Z].*[A-Z]/.test(bare)) add(bare, slug, slugs.includes(slug));
  }
}
// Longest phrases first, so "stochastic gradient descent" wins over "gradient descent".
const ordered = [...candidates.values()].sort((a, b) => b.phrase.length - a.phrase.length);

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function scan(slug) {
  const md = readFileSync(join(ENTRIES, slug, 'index.md'), 'utf8');
  const linked = new Set([...md.matchAll(/\]\(entry:([a-z0-9-]+)\)/g)].map((m) => m[1]));
  // Blank out regions we must not link inside, keeping offsets so line numbers stay right.
  const masked = md
    .replace(/```[\s\S]*?```/g, (m) => ' '.repeat(m.length))
    .replace(/`[^`\n]*`/g, (m) => ' '.repeat(m.length))
    .replace(/^#{1,6} .*$/gm, (m) => ' '.repeat(m.length))
    .replace(/!?\[[^\]]*\]\([^)]*\)/g, (m) => ' '.repeat(m.length));
  const taken = []; // [start, end] ranges already claimed by a longer phrase
  const out = [];
  for (const c of ordered) {
    if (c.slug === slug || linked.has(c.slug) || out.some((o) => o.slug === c.slug)) continue;
    const re = new RegExp(`(?<![\\w-])${escapeRe(c.phrase)}(?:s|es)?(?![\\w-])`, 'i');
    const m = re.exec(masked);
    if (!m) continue;
    const start = m.index, end = start + m[0].length;
    if (taken.some(([a, b]) => start < b && end > a)) continue;
    taken.push([start, end]);
    const line = md.slice(0, start).split('\n').length;
    const lineText = md.split('\n')[line - 1];
    out.push({ slug: c.slug, exists: c.exists, text: md.slice(start, end), line, context: lineText.trim().slice(0, 160) });
  }
  return out.sort((a, b) => a.line - b.line);
}

const targets = only.length ? only : slugs;
const results = {};
for (const slug of targets) {
  if (!slugs.includes(slug)) {
    console.error(`No entry "${slug}".`);
    process.exit(2);
  }
  results[slug] = scan(slug);
}

if (asJson) {
  console.log(JSON.stringify(results, null, 2));
} else {
  let total = 0;
  for (const [slug, found] of Object.entries(results)) {
    if (!found.length) continue;
    console.log(`\n${slug}/index.md`);
    for (const f of found) {
      total++;
      console.log(`  line ${f.line}: "${f.text}" -> entry:${f.slug}${f.exists ? '' : '  (red link: entry not written yet)'}`);
      console.log(`      ${f.context}`);
    }
  }
  console.log(`\n${total} suggestion(s). Check each one in context before linking.`);
}
