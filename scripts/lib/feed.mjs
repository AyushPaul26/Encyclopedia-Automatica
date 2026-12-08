// The feed's build-time half: turn the entries into a compact index the browser can
// rank without a server. See docs/design/feed.md.
//
// Everything here is pure (no file system, no clock) so it can be unit-tested.

export const NEIGHBOURS = 8; // similar entries kept per entry
export const MIN_SIM = 0.05; // weaker similarities are dropped
const BOOST = { link: 0.15, related: 0.15, path: 0.1 }; // editorial signals added to text similarity
const FIELD = { title: 3, tags: 3, summary: 2, body: 1 }; // how much each field counts

const STOP = new Set(
  ('the and for are but not you all any can had her was one our out has have this that with from they will would there their what ' +
    'about which when make like time just know take into year your some could them than then now only its over also back after use ' +
    'two how first well way even new want because these give most where while each such more less very much many been being were ' +
    'does did both between through same other another every those too may might must should here see called often usually example ' +
    'instead without within around until since still').split(' '),
);

/** Words of a Markdown text: lowercase, no code, formulas, links' targets or stop words, plurals folded. */
export function tokens(text) {
  const plain = String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\$[^$\n]*\$/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/\]\([^)]*\)/g, ' ')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '');
  const out = [];
  for (const w of plain.match(/[a-z][a-z'-]*[a-z]/g) || []) {
    const word = w.replace(/'s$/, '').replace(/['-]/g, '');
    if (word.length < 3 || STOP.has(word)) continue;
    out.push(word.length > 4 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word);
  }
  return out;
}

/** Weighted term counts of one entry. Tags are kept apart from words (`#tag`). */
function termCounts(e) {
  const tf = new Map();
  const add = (list, w) => list.forEach((t) => tf.set(t, (tf.get(t) || 0) + w));
  add(tokens(e.title), FIELD.title);
  add(tokens(e.summary), FIELD.summary);
  add(tokens(e.body), FIELD.body);
  add((e.tags || []).map((t) => `#${t}`), FIELD.tags);
  return tf;
}

/** Unit-length TF-IDF vectors, one Map(term -> weight) per entry. */
export function vectors(entries) {
  const counts = entries.map(termCounts);
  const df = new Map();
  for (const tf of counts) for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
  const n = entries.length;
  return counts.map((tf) => {
    const v = new Map();
    let norm = 0;
    for (const [t, c] of tf) {
      const w = (1 + Math.log(c)) * Math.log((n + 1) / (df.get(t) + 0.5));
      if (w <= 0) continue;
      v.set(t, w);
      norm += w * w;
    }
    norm = Math.sqrt(norm) || 1;
    for (const [t, w] of v) v.set(t, w / norm);
    return v;
  });
}

export function cosine(a, b) {
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  let dot = 0;
  for (const [t, w] of small) {
    const x = big.get(t);
    if (x) dot += w * x;
  }
  return dot;
}

const round = (x, d = 3) => Math.round(x * 10 ** d) / 10 ** d;

/**
 * Build the feed index.
 *
 * @param entries  [{ slug, title, summary, body, tags, kind, area, demos, hook, sources, added }]
 *                 `added` is an ISO date or null; `demos` a count; `kind` a display label.
 * @param links    Map(slug -> Set of slugs its text links to)
 * @param related  Map(slug -> list of slugs in its "See also")
 * @param paths    [{ steps: [{ entry }] }]
 * @param wanted   [{ slug, term, from }] entries not written yet, `from` = how many entries link to them
 * @returns { items, wanted } where each item is
 *   { s: slug, t: title, d: summary, h: hook, k: kind label, a: area, g: tags, m: demo count,
 *     n: day it was added (days since 1970, or 0), q: prior 0..1, r: [[item index, similarity], …] }
 */
export function buildFeedIndex({ entries, links = new Map(), related = new Map(), paths = [], wanted = [] }) {
  const index = new Map(entries.map((e, i) => [e.slug, i]));
  const vecs = vectors(entries);

  // Editorial links, in both directions: text links, "See also", and sharing a learning path.
  const pair = (i, j) => (i < j ? `${i} ${j}` : `${j} ${i}`);
  const boost = new Map();
  const bump = (a, b, by) => {
    const i = index.get(a);
    const j = index.get(b);
    if (i === undefined || j === undefined || i === j) return;
    boost.set(pair(i, j), (boost.get(pair(i, j)) || 0) + by);
  };
  const seenPairs = new Set();
  const once = (kind, a, b) => {
    const i = index.get(a);
    const j = index.get(b);
    if (i === undefined || j === undefined) return false;
    const key = `${kind} ${pair(i, j)}`;
    if (seenPairs.has(key)) return false;
    seenPairs.add(key);
    return true;
  };
  const inbound = new Map();
  for (const [from, tos] of links)
    for (const to of tos) {
      inbound.set(to, (inbound.get(to) || 0) + 1);
      if (once('link', from, to)) bump(from, to, BOOST.link);
    }
  for (const [from, tos] of related) for (const to of tos || []) if (once('related', from, to)) bump(from, to, BOOST.related);
  const inPath = new Set();
  for (const p of paths) {
    const steps = (p.steps || []).map((s) => s.entry);
    steps.forEach((s) => inPath.add(s));
    for (let a = 0; a < steps.length; a++) for (let b = a + 1; b < steps.length; b++) if (once('path', steps[a], steps[b])) bump(steps[a], steps[b], BOOST.path);
  }

  const sims = entries.map(() => []);
  for (let i = 0; i < entries.length; i++)
    for (let j = i + 1; j < entries.length; j++) {
      const s = Math.min(1, cosine(vecs[i], vecs[j]) + (boost.get(pair(i, j)) || 0));
      if (s < MIN_SIM) continue;
      sims[i].push([j, s]);
      sims[j].push([i, s]);
    }

  const items = entries.map((e, i) => {
    // How much the entry deserves a place before we know anything about the reader.
    const q =
      0.35 * (e.demos > 0 ? 1 : 0) +
      0.25 * Math.min(1, (inbound.get(e.slug) || 0) / 5) +
      0.15 * (e.hook ? 1 : 0) +
      0.15 * (inPath.has(e.slug) ? 1 : 0) +
      0.1 * Math.min(1, (e.sources || 0) / 3);
    const day = e.added ? Math.floor(Date.parse(`${e.added}T00:00:00Z`) / 86400000) : 0;
    return {
      s: e.slug,
      t: e.title,
      d: e.summary,
      ...(e.hook ? { h: e.hook } : {}),
      ...(e.kind ? { k: e.kind } : {}),
      a: e.area || 'other',
      g: (e.tags || []).slice(0, 6),
      m: e.demos || 0,
      n: Number.isFinite(day) ? day : 0,
      q: round(q, 2),
      r: sims[i]
        .sort((x, y) => y[1] - x[1] || x[0] - y[0])
        .slice(0, NEIGHBOURS)
        .map(([j, s]) => [j, round(s)]),
    };
  });

  return {
    items,
    wanted: wanted
      .filter((w) => !index.has(w.slug))
      .sort((a, b) => (b.from || 0) - (a.from || 0) || a.slug.localeCompare(b.slug))
      .slice(0, 60)
      .map((w) => ({ s: w.slug, t: w.term, f: w.from || 0 })),
  };
}
