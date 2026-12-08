// The rules of Encyclopedia Automatica.
//
// This file is the single source of truth for what may be auto-merged.
// It has NO dependencies on purpose: the privileged auto-merge job imports it
// without running `npm install`, so no package code ever runs with write access.

export const LANGS = {
  fr: 'Français',
  es: 'Español',
  de: 'Deutsch',
  pt: 'Português',
  it: 'Italiano',
  ja: '日本語',
};

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_SLUG = 60;

export const LIMITS = {
  textFile: 64 * 1024, // index.md, meta.yml, translations
  demo: 48 * 1024, // each demo file
  demos: 6, // demo files per entry
  image: 200 * 1024, // each image
  entry: 400 * 1024, // whole folder
  images: 3, // images per entry
};

const IMAGE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*\.(png|jpe?g|webp)$/;
// demo.js is the entry's main demo; demo-<name>.js are extra ones.
const DEMO_RE = /^demo(?:-([a-z0-9]+(?:-[a-z0-9]+)*))?\.js$/;
const TRANSLATION_RE = new RegExp(`^index\\.(${Object.keys(LANGS).join('|')})\\.md$`);

/** Is this a filename allowed inside an entry folder? */
export function isAllowedEntryFile(name) {
  return (
    name === 'index.md' ||
    name === 'meta.yml' ||
    (DEMO_RE.test(name) && name.length <= 50) ||
    TRANSLATION_RE.test(name) ||
    IMAGE_RE.test(name)
  );
}

export function isDemo(name) {
  return DEMO_RE.test(name);
}

/** The name used to place a demo in the text: `main` for demo.js, `<name>` for demo-<name>.js. */
export function demoName(file) {
  const m = DEMO_RE.exec(file);
  return m ? m[1] || 'main' : null;
}

/**
 * A demo's own title and description, from comment lines at the top of the file:
 *   // @title Watch a qubit on the Bloch sphere
 *   // @description Drag the state and measure it.
 */
export function demoHeader(code) {
  const out = {};
  for (const line of String(code).split('\n').slice(0, 15)) {
    const m = /^\s*\/\/\s*@(title|description)\s+(.+?)\s*$/.exec(line);
    if (m && !out[m[1]]) out[m[1]] = m[2];
  }
  return out;
}

export function isImage(name) {
  return IMAGE_RE.test(name);
}

export function translationLang(name) {
  const m = TRANSLATION_RE.exec(name);
  return m ? m[1] : null;
}

export function isValidSlug(slug) {
  return typeof slug === 'string' && slug.length <= MAX_SLUG && SLUG_RE.test(slug);
}

/**
 * Decide which lane a pull request belongs to, from its list of changed files.
 *
 * files: [{ filename, status }] as returned by the GitHub "list pull request files" API
 *        (status is one of added, modified, removed, renamed, copied, changed, unchanged).
 *
 * Content lane (auto-merge): every file is ADDED, inside exactly one folder
 * entries/<slug>/, with an allowed filename. Adding a demo or a translation to an
 * existing entry is fine; changing or deleting anything is not.
 *
 * Everything else is the engine lane and waits for a human.
 */
export function classifyPR(files) {
  const reasons = [];
  if (!Array.isArray(files) || files.length === 0) {
    return { lane: 'engine', reasons: ['The PR changes no files.'] };
  }
  if (files.length > 2 + LIMITS.demos + LIMITS.images + Object.keys(LANGS).length) {
    reasons.push(`The PR changes ${files.length} files, which is more than one entry can hold.`);
  }

  // File names come from contributors and end up in a bot comment: keep them inert.
  const show = (name) => String(name).replace(/[`<>\r\n]/g, '').slice(0, 120);

  const slugs = new Set();
  for (const f of files) {
    const parts = String(f.filename).split('/');
    if (parts.length !== 3 || parts[0] !== 'entries') {
      reasons.push(`\`${show(f.filename)}\` is outside \`entries/<slug>/\`.`);
      continue;
    }
    const [, slug, name] = parts;
    if (!isValidSlug(slug)) {
      reasons.push(`\`${show(slug)}\` is not a valid slug (lowercase letters, digits and single dashes, max ${MAX_SLUG}).`);
    }
    if (!isAllowedEntryFile(name)) {
      reasons.push(`\`${show(name)}\` is not an allowed file name inside an entry.`);
    }
    if (f.status !== 'added') {
      reasons.push(`\`${show(f.filename)}\` is ${show(f.status)}; automatic merges only add new files.`);
    }
    slugs.add(slug);
  }
  if (slugs.size > 1) {
    reasons.push(`The PR touches ${slugs.size} entries (${[...slugs].slice(0, 10).map(show).join(', ')}); one entry per PR.`);
  }

  if (reasons.length) return { lane: 'engine', reasons };
  return { lane: 'content', slug: [...slugs][0] };
}

export const FIX_MAX_CHANGES = 40; // lines added plus lines removed, over the whole pull request

/**
 * Is this pull request shaped like a fix to an entry's text? It must only modify the article
 * (index.md) or its translations (index.<lang>.md) in ONE entry folder, and stay small.
 * `files` are the GitHub API's: { filename, status, changes }. Returns { slug, changes } or null.
 * The shape alone merges nothing: the merge bot also needs a confirmed bug that it closes.
 */
export function classifyFix(files) {
  if (!Array.isArray(files) || files.length === 0 || files.length > 1 + Object.keys(LANGS).length) return null;
  const slugs = new Set();
  let changes = 0;
  for (const f of files) {
    const parts = String(f.filename).split('/');
    if (parts.length !== 3 || parts[0] !== 'entries' || !isValidSlug(parts[1])) return null;
    if (f.status !== 'modified') return null;
    if (parts[2] !== 'index.md' && !translationLang(parts[2])) return null;
    if (!Number.isInteger(f.changes) || f.changes < 1) return null;
    changes += f.changes;
    slugs.add(parts[1]);
  }
  if (slugs.size !== 1 || changes > FIX_MAX_CHANGES) return null;
  return { slug: [...slugs][0], changes };
}

// ---------------------------------------------------------------------------
// Entry content rules. Used by the validator in CI and by the build.
// ---------------------------------------------------------------------------

const HREF_OK = /^(https:\/\/[^\s<>"']+|entry:[a-z0-9-]+|#[A-Za-z0-9_-]*)$/;

export function isSafeHref(href) {
  return typeof href === 'string' && HREF_OK.test(href);
}

/**
 * Validate a parsed meta.yml object. Returns a list of error strings.
 */
/**
 * Kinds of entry. Each kind has its own template (entries/_templates/<kind>/),
 * its own infobox fields, and kind-specific checks in the grade-article skill.
 * Fields are listed in the order the infobox shows them; all are optional.
 */
export const KINDS = {
  concept: {
    label: 'Concept',
    description: 'An idea, quantity or phenomenon: softmax, overfitting, a qubit.',
    fields: {
      field: 'Field',
      also_known_as: 'Also known as',
      introduced_by: 'Introduced by',
      named_by: 'Named by',
      year: 'Year',
      key_results: 'Key results',
      opposite: 'Opposite',
      used_in: 'Used in',
    },
  },
  algorithm: {
    label: 'Algorithm',
    description: 'A step-by-step procedure: gradient descent, k-means, the perceptron learning rule.',
    fields: {
      task: 'Task',
      introduced_by: 'Introduced by',
      year: 'Year',
      named_by: 'Named by',
      key_parameters: 'Key parameters',
      guarantee: 'Guarantee',
      variants: 'Variants',
    },
  },
  problem: {
    label: 'Problem',
    description: 'A theorem, conjecture or open problem: Banach–Tarski, Collatz, busy beaver.',
    fields: {
      field: 'Field',
      also_known_as: 'Also known as',
      posed_by: 'Posed by',
      year: 'Year posed',
      status: 'Status',
      solved_by: 'Proved by',
      solved_year: 'Year proved',
      depends_on: 'Depends on',
      evidence: 'Evidence',
      status_note: 'Progress',
    },
  },
  experiment: {
    label: 'Experiment',
    description: 'An experiment or observation and what it showed: the double-slit experiment.',
    fields: {
      field: 'Field',
      first_performed_by: 'First performed by',
      year: 'Year',
      demonstrates: 'Demonstrates',
      performed_with: 'Performed with',
      notable_versions: 'Notable versions',
    },
  },
  system: {
    label: 'System',
    description: 'A rule-based system, machine or model that can be run: Langton’s ant, AlphaGo.',
    fields: {
      field: 'Field',
      created_by: 'Created by',
      year: 'Year',
      rules: 'Rules',
      behaviour: 'Behaviour',
      open_questions: 'Open questions',
    },
  },
  person: {
    label: 'Person',
    description: 'Someone whose ideas or work an entry explains: Richard Feynman, Ada Lovelace, Alan Turing.',
    fields: {
      known_for: 'Known for',
      field: 'Field',
      born: 'Born',
      died: 'Died',
      nationality: 'Nationality',
      education: 'Education',
      notable_work: 'Notable work',
      awards: 'Awards',
    },
  },
};
// Infobox fields that may be a bare year (1937) as well as text.
const DATE_FIELD = /(^|_)(year|born|died)$/;
export const PROBLEM_STATUS = ['open', 'proved', 'disproved', 'partly solved', 'independent'];

export function validateMeta(meta) {
  const errors = [];
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) {
    return ['meta.yml must be a mapping with at least `title` and `summary`.'];
  }
  const allowed = new Set(['title', 'summary', 'hook', 'kind', 'infobox', 'tags', 'related', 'sources', 'demo']);
  for (const k of Object.keys(meta)) {
    if (!allowed.has(k)) errors.push(`meta.yml: unknown field \`${k}\`.`);
  }
  const str = (v, min, max) => typeof v === 'string' && v.trim().length >= min && v.length <= max;
  if (!str(meta.title, 1, 80)) errors.push('meta.yml: `title` must be a string of 1–80 characters.');
  if (!str(meta.summary, 10, 240)) errors.push('meta.yml: `summary` must be a string of 10–240 characters.');

  const slugList = (key, max) => {
    if (meta[key] === undefined) return;
    if (!Array.isArray(meta[key]) || meta[key].length > max || !meta[key].every(isValidSlug)) {
      errors.push(`meta.yml: \`${key}\` must be a list of at most ${max} slugs.`);
    }
  };
  if (meta.hook !== undefined) {
    const h = meta.hook;
    if (!str(h, 20, 220) || (String(h).match(/\*\*[^*\n]+?\*\*/g) || []).length !== 1 || /[<>`\[\]]/.test(h)) {
      errors.push('meta.yml: `hook` must be a "Did you know" fact of 20–220 characters, written to follow "… that", with the subject marked once in **bold** and no other markup.');
    }
  }
  if (meta.kind !== undefined && !Object.hasOwn(KINDS, meta.kind)) {
    errors.push(`meta.yml: \`kind\` must be one of ${Object.keys(KINDS).join(', ')}.`);
  }
  if (meta.infobox !== undefined) {
    const box = meta.infobox;
    const kind = KINDS[meta.kind];
    if (!kind) errors.push('meta.yml: `infobox` needs a `kind`.');
    else if (!box || typeof box !== 'object' || Array.isArray(box)) errors.push('meta.yml: `infobox` must be a mapping of fields.');
    else {
      for (const [k, v] of Object.entries(box)) {
        if (!Object.hasOwn(kind.fields, k)) {
          errors.push(`meta.yml: \`infobox.${k}\` isn't a field of the ${meta.kind} kind (fields: ${Object.keys(kind.fields).join(', ')}).`);
        } else if (Number.isInteger(v) ? !(DATE_FIELD.test(k) && v > -10000 && v <= 2100) : !str(v, 1, 160)) {
          errors.push(`meta.yml: \`infobox.${k}\` must be ${DATE_FIELD.test(k) ? 'a year or text of 1–160 characters' : 'text of 1–160 characters'}.`);
        } else if (typeof v === 'string' && /[<>`\[\]]/.test(v)) {
          errors.push(`meta.yml: \`infobox.${k}\` must be plain text (no links, code or HTML).`);
        } else if (meta.kind === 'problem' && k === 'status' && !PROBLEM_STATUS.includes(v)) {
          errors.push(`meta.yml: \`infobox.status\` must be one of ${PROBLEM_STATUS.join(', ')}.`);
        }
      }
    }
  }
  slugList('tags', 8);
  slugList('related', 12);

  if (meta.sources !== undefined) {
    if (
      !Array.isArray(meta.sources) ||
      meta.sources.length > 10 ||
      !meta.sources.every(
        (s) => s && typeof s === 'object' && str(s.title, 1, 200) && typeof s.url === 'string' && /^https:\/\/\S+$/.test(s.url) && s.url.length <= 500,
      )
    ) {
      errors.push('meta.yml: `sources` must be a list of at most 10 `{ title, url }` items with https URLs.');
    }
  }
  if (meta.demo !== undefined) {
    const d = meta.demo;
    if (!d || typeof d !== 'object' || !str(d.title, 1, 80) || (d.description !== undefined && !str(d.description, 1, 400))) {
      errors.push('meta.yml: `demo` must be `{ title, description? }`.');
    }
  }
  return errors;
}

/**
 * Validate demo.js source text. The demo is inlined into a sandboxed iframe's
 * srcdoc, so it must not be able to break out of its <script> element.
 */
export function validateDemo(code, fileName = 'demo.js') {
  const errors = [];
  if (/<\/?script/i.test(code) || /<!--/.test(code)) {
    errors.push(`${fileName} must not contain \`<script\`, \`</script\` or \`<!--\` (build the strings in pieces if you need them).`);
  }
  if (code.trim().length === 0) errors.push(`${fileName} is empty.`);
  const { title, description } = demoHeader(code);
  if (title !== undefined && (title.length > 80 || /[<>`[\]]/.test(title))) errors.push(`${fileName}: \`// @title\` must be plain text of at most 80 characters.`);
  if (description !== undefined && (description.length > 400 || /[<>`[\]]/.test(description))) {
    errors.push(`${fileName}: \`// @description\` must be plain text of at most 400 characters.`);
  }
  return errors;
}

/** Demo names placed in the text with a fenced block: ```demo\n<name>\n``` */
export function placedDemos(md) {
  return [...String(md).matchAll(/^```demo[ \t]*\n[ \t]*([a-z0-9-]+)[ \t]*\n```[ \t]*$/gm)].map((m) => m[1]);
}

/** Validate a markdown body (index.md or a translation). */
export function validateMarkdown(md, { fileName, imageNames = [], demoNames = null }) {
  const errors = [];
  if (demoNames) {
    const placed = placedDemos(md);
    for (const n of placed) {
      if (!demoNames.includes(n)) errors.push(`${fileName}: there is no demo called \`${n}\` in this entry (it has: ${demoNames.join(', ') || 'none'}).`);
    }
    for (const n of new Set(placed)) if (placed.filter((x) => x === n).length > 1) errors.push(`${fileName}: the demo \`${n}\` is placed more than once.`);
  }
  if (md.trim().length < 200) errors.push(`${fileName}: an entry needs at least 200 characters of text.`);
  if (/^#\s/m.test(md)) errors.push(`${fileName}: don't use a top-level \`#\` heading; the title comes from meta.yml. Start at \`##\`.`);

  // Inline links and images: [text](href) / ![alt](src)
  const linkRe = /(!?)\[[^\]]*\]\(\s*<?([^)\s>]*)>?(?:\s+"[^"]*")?\s*\)/g;
  for (const m of md.matchAll(linkRe)) {
    const [, bang, href] = m;
    if (bang) {
      if (!imageNames.includes(href)) {
        errors.push(`${fileName}: image \`${href}\` must be a file in this entry's folder.`);
      }
    } else if (!isSafeHref(href)) {
      errors.push(`${fileName}: link \`${href}\` is not allowed. Use https://…, entry:<slug>, or #anchor.`);
    }
  }
  // Raw HTML is escaped at build time; flag it so authors aren't surprised.
  const withoutCodeOrMath = md.replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '').replace(/\$\$[\s\S]*?\$\$/g, '').replace(/\$[^$\n]+\$/g, '');
  if (/<[a-zA-Z][^>]*>/.test(withoutCodeOrMath)) {
    errors.push(`${fileName}: raw HTML is not rendered. Use Markdown only.`);
  }
  return errors;
}

/** Validate a learning path (paths/<slug>.yml). Steps may name entries that don't exist yet. */
export function validatePath(path, name = 'path') {
  const errors = [];
  if (!path || typeof path !== 'object' || Array.isArray(path)) return [`${name}: must be a mapping with \`title\`, \`summary\` and \`steps\`.`];
  const allowed = new Set(['title', 'summary', 'steps']);
  for (const k of Object.keys(path)) if (!allowed.has(k)) errors.push(`${name}: unknown field \`${k}\`.`);
  const str = (v, min, max) => typeof v === 'string' && v.trim().length >= min && v.length <= max;
  const plain = (v) => !/[<>`\[\]]/.test(v);
  if (!str(path.title, 3, 80) || !plain(path.title)) errors.push(`${name}: \`title\` must be plain text of 3–80 characters.`);
  if (!str(path.summary, 10, 240) || !plain(path.summary)) errors.push(`${name}: \`summary\` must be plain text of 10–240 characters.`);
  if (!Array.isArray(path.steps) || path.steps.length < 3 || path.steps.length > 20) {
    errors.push(`${name}: \`steps\` must be a list of 3–20 steps.`);
    return errors;
  }
  const seen = new Set();
  path.steps.forEach((st, i) => {
    const where = `${name}: step ${i + 1}`;
    if (!st || typeof st !== 'object' || Array.isArray(st)) return errors.push(`${where} must be \`{ entry, why }\`.`);
    for (const k of Object.keys(st)) if (k !== 'entry' && k !== 'why') errors.push(`${where}: unknown field \`${k}\`.`);
    if (!isValidSlug(st.entry)) errors.push(`${where}: \`entry\` must be an entry slug.`);
    else if (seen.has(st.entry)) errors.push(`${where}: \`${st.entry}\` is already a step.`);
    seen.add(st.entry);
    if (!str(st.why, 10, 200) || !plain(st.why)) errors.push(`${where}: \`why\` must be plain text of 10–200 characters saying why this step comes here.`);
  });
  return errors;
}
