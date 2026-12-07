// Detect content copied from elsewhere in the encyclopedia: a demo.js or index.md
// that is identical, or nearly identical, to another entry's.
//
// Text is normalised (comments, whitespace, case and Markdown punctuation removed),
// split into words, and compared as overlapping 5-word "shingles". The score is the
// share of shingles the two files have in common (Jaccard similarity), from 0 to 1.
// Renaming a few variables or reflowing paragraphs barely changes it; two independent
// demos that share boilerplate such as canvas setup stay far below the thresholds.

export const THRESHOLDS = { demo: 0.5, article: 0.35, translation: 0.9 };
const K = 5;

export function normalizeCode(src) {
  return String(src)
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:"'`\\])\/\/[^\n]*/g, '$1 ')
    .toLowerCase();
}

export function normalizeText(md) {
  return String(md)
    .replace(/\]\([^)]*\)/g, ' ') // keep link text, drop targets
    .replace(/[`*_#>|[\]()~-]+/g, ' ')
    .toLowerCase();
}

export function shingles(text) {
  const words = text.match(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) || [];
  const set = new Set();
  if (words.length < K) {
    if (words.length) set.add(words.join(' '));
    return set;
  }
  for (let i = 0; i + K <= words.length; i++) set.add(words.slice(i, i + K).join(' '));
  return set;
}

export function similarity(a, b) {
  if (!a.size || !b.size) return 0;
  let common = 0;
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  for (const s of small) if (large.has(s)) common++;
  return common / (a.size + b.size - common);
}

/**
 * Find copies among entries.
 * @param entries  [{ slug, demo?: string, body: string, translations: { lang: text } }]
 * @param changed  optional Set of "slug/file" paths: only report pairs where the copy is one of these
 * @returns [{ file, of, score, kind }] where `file` copies `of`
 */
export function findDuplicates(entries, changed = null) {
  const prep = entries.map((e) => ({
    slug: e.slug,
    demos: (e.demos || (e.demo ? [{ file: 'demo.js', code: e.demo }] : [])).map((d) => ({ file: `${e.slug}/${d.file}`, sh: shingles(normalizeCode(d.code)) })),
    article: shingles(normalizeText(e.body)),
    translations: Object.entries(e.translations || {}).map(([lang, t]) => [lang, shingles(normalizeText(t))]),
  }));
  const found = [];
  const wanted = (file) => !changed || changed.has(file);
  for (let i = 0; i < prep.length; i++) {
    for (let j = 0; j < prep.length; j++) {
      if (i === j) continue;
      const a = prep[i];
      const b = prep[j];
      // Report each pair once in --all mode (i < j), but in changed mode report the changed side.
      const pairs = [
        ...a.demos.flatMap((da) => b.demos.map((db) => ['demo', true, da.file, db.file, () => similarity(da.sh, db.sh)])),
        ['article', true, `${a.slug}/index.md`, `${b.slug}/index.md`, () => similarity(a.article, b.article)],
      ];
      for (const [kind, ok, file, of, score] of pairs) {
        if (!ok || (!changed && i > j) || !wanted(file)) continue;
        const s = score();
        if (s >= THRESHOLDS[kind]) found.push({ kind, file, of, score: s, mutual: !changed });
      }
    }
  }
  // Two demos of the same entry that are copies of each other.
  for (const a of prep) {
    for (let i = 0; i < a.demos.length; i++) {
      for (let j = 0; j < a.demos.length; j++) {
        if (i === j || (!changed && i > j) || !wanted(a.demos[i].file)) continue;
        const s = similarity(a.demos[i].sh, a.demos[j].sh);
        if (s >= THRESHOLDS.demo) found.push({ kind: 'demo', file: a.demos[i].file, of: a.demos[j].file, score: s, mutual: !changed });
      }
    }
  }

  // A "translation" that is really the English text, or another entry's text.
  for (const a of prep) {
    for (const [lang, t] of a.translations) {
      const file = `${a.slug}/index.${lang}.md`;
      if (!wanted(file)) continue;
      const s = similarity(t, a.article);
      if (s >= THRESHOLDS.translation) found.push({ kind: 'translation', file, of: `${a.slug}/index.md`, score: s });
    }
  }
  return found;
}

export function describeDuplicate(d) {
  const pct = `${Math.round(d.score * 100)}%`;
  if (d.kind === 'translation') {
    return `entries/${d.file} is ${pct} the same as entries/${d.of}: it doesn't look translated.`;
  }
  if (d.mutual) return `entries/${d.file} and entries/${d.of} are ${pct} the same. One of them is a copy of the other.`;
  const what = d.kind === 'demo' ? 'a demo written for this entry’s own topic' : 'an article written for this entry’s own topic, in your own words';
  return `entries/${d.file} is ${pct} the same as entries/${d.of}. Copies of existing content aren't merged; please contribute ${what}.`;
}
