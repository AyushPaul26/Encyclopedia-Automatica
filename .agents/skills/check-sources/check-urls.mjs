#!/usr/bin/env node
// Resolve every source URL in an entry's meta.yml and print what each one points to.
//
//   node .agents/skills/check-sources/check-urls.mjs entries/<slug>/meta.yml
//
// For each source: HTTP status, final URL after redirects, and the page <title>
// (or the DOI metadata title, for doi.org links). It does not judge whether a
// source supports a claim; that needs reading, see SKILL.md.

import { readFileSync } from 'node:fs';
import YAML from 'yaml';

const file = process.argv[2];
if (!file) {
  console.error('usage: check-urls.mjs entries/<slug>/meta.yml');
  process.exit(2);
}
const meta = YAML.parse(readFileSync(file, 'utf8')) || {};
const sources = Array.isArray(meta.sources) ? meta.sources : [];
if (!sources.length) {
  console.log('No sources listed.');
  process.exit(0);
}

const UA = 'EncyclopediaAutomatica-source-check/1.0 (+https://github.com/yolo-hipster/Encyclopedia-Automatica)';

async function doiTitle(url) {
  const doi = url.replace(/^https:\/\/(dx\.)?doi\.org\//, '');
  try {
    const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, { headers: { 'User-Agent': UA } });
    if (!res.ok) return { registered: res.status !== 404, title: null };
    const m = (await res.json()).message;
    const authors = (m.author || []).slice(0, 3).map((a) => a.family).filter(Boolean).join(', ');
    const year = m.issued?.['date-parts']?.[0]?.[0];
    return { registered: true, title: `${authors}${year ? ` (${year})` : ''}: ${(m.title || [''])[0]}` };
  } catch {
    return { registered: null, title: null };
  }
}

async function check({ title, url }) {
  const out = { title, url, status: null, final: null, pageTitle: null, note: '' };
  try {
    const res = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': UA, Accept: 'text/html,application/pdf;q=0.9,*/*;q=0.8' }, signal: AbortSignal.timeout(20000) });
    out.status = res.status;
    out.final = res.url;
    const type = res.headers.get('content-type') || '';
    if (type.includes('html')) {
      const html = (await res.text()).slice(0, 200000);
      out.pageTitle = (/<title[^>]*>([^<]{0,300})<\/title>/i.exec(html)?.[1] || '').replace(/\s+/g, ' ').trim() || null;
    } else if (type.includes('pdf')) {
      out.pageTitle = '(PDF)';
    }
    if (res.status === 403 || res.status === 429) out.note = 'blocked by the site; check with a browser before calling it invalid';
    else if (res.status >= 400) out.note = 'not reachable';
  } catch (e) {
    out.note = `request failed: ${e.name === 'TimeoutError' ? 'timeout' : e.message}`;
  }
  if (/^https:\/\/(dx\.)?doi\.org\//.test(url)) {
    const d = await doiTitle(url);
    if (d.registered === false) out.note = 'DOI is not registered (possibly fabricated)';
    if (d.title) out.doiTitle = d.title;
  }
  return out;
}

const results = [];
for (const s of sources) results.push(await check(s));
results.forEach((r, i) => {
  console.log(`\n#${i + 1} ${r.title}`);
  console.log(`   url:    ${r.url}`);
  console.log(`   status: ${r.status ?? '-'}${r.final && r.final !== r.url ? `  ->  ${r.final}` : ''}`);
  if (r.doiTitle) console.log(`   DOI:    ${r.doiTitle}`);
  if (r.pageTitle) console.log(`   page:   ${r.pageTitle}`);
  if (r.note) console.log(`   note:   ${r.note}`);
});
console.log('\nCompare each listed title with the DOI or page title above. A mismatch means the citation is wrong or invented.');
