import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import {
  LIMITS,
  demoHeader,
  demoName,
  isAllowedEntryFile,
  isDemo,
  isImage,
  isValidSlug,
  translationLang,
  validateDemo,
  validateMarkdown,
  validateMeta,
} from './rules.mjs';
import { checkMath } from './math.mjs';
import { MAX_DIAGRAM, findDiagrams } from './diagrams.mjs';

export const ROOT = new URL('../../', import.meta.url).pathname;
export const ENTRIES_DIR = join(ROOT, 'entries');

export function listSlugs() {
  return readdirSync(ENTRIES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_'))
    .map((d) => d.name)
    .sort();
}

/** Load one entry from disk and validate it. Returns { entry, errors }. */
export function loadEntry(slug) {
  const dir = join(ENTRIES_DIR, slug);
  const errors = [];
  if (!isValidSlug(slug)) errors.push(`Folder name \`${slug}\` is not a valid slug.`);
  if (!existsSync(dir)) return { entry: null, errors: [`entries/${slug}/ does not exist.`] };

  const files = readdirSync(dir);
  let total = 0;
  const images = [];
  const translations = {};
  for (const name of files) {
    const p = join(dir, name);
    const st = statSync(p);
    if (!st.isFile()) {
      errors.push(`${slug}/${name}: sub-folders are not allowed.`);
      continue;
    }
    total += st.size;
    if (!isAllowedEntryFile(name)) {
      errors.push(`${slug}/${name}: file name not allowed.`);
      continue;
    }
    if (isImage(name)) {
      images.push(name);
      if (st.size > LIMITS.image) errors.push(`${slug}/${name}: images must be under ${LIMITS.image / 1024} KB.`);
    } else if (isDemo(name)) {
      if (st.size > LIMITS.demo) errors.push(`${slug}/${name} must be under ${LIMITS.demo / 1024} KB.`);
    } else if (st.size > LIMITS.textFile) {
      errors.push(`${slug}/${name} must be under ${LIMITS.textFile / 1024} KB.`);
    }
    const lang = translationLang(name);
    if (lang) translations[lang] = readFileSync(p, 'utf8');
  }
  if (images.length > LIMITS.images) errors.push(`${slug}: at most ${LIMITS.images} images.`);
  if (total > LIMITS.entry) errors.push(`${slug}: the whole entry must be under ${LIMITS.entry / 1024} KB.`);

  if (!files.includes('meta.yml')) errors.push(`${slug}: missing meta.yml.`);
  if (!files.includes('index.md')) errors.push(`${slug}: missing index.md.`);
  if (errors.some((e) => e.includes('missing'))) return { entry: null, errors };

  let meta = null;
  try {
    meta = YAML.parse(readFileSync(join(dir, 'meta.yml'), 'utf8'), { maxAliasCount: 0 });
  } catch (e) {
    errors.push(`${slug}/meta.yml is not valid YAML: ${e.message.split('\n')[0]}`);
  }
  if (meta !== null) errors.push(...validateMeta(meta).map((e) => `${slug}/${e}`));

  // Demos: demo.js first, then demo-<name>.js in name order.
  const demoFiles = files.filter(isDemo).sort((a, b) => (a === 'demo.js' ? -1 : b === 'demo.js' ? 1 : a.localeCompare(b)));
  if (demoFiles.length > LIMITS.demos) errors.push(`${slug}: at most ${LIMITS.demos} demos.`);
  const demos = demoFiles.map((file) => {
    const code = readFileSync(join(dir, file), 'utf8');
    errors.push(...validateDemo(code, file).map((e) => `${slug}/${e}`));
    const head = demoHeader(code);
    const fromMeta = file === 'demo.js' ? meta?.demo || {} : {};
    return { file, name: demoName(file), code, title: fromMeta.title || head.title || null, description: fromMeta.description || head.description || null };
  });
  const demoNames = demos.map((d) => d.name);

  const body = readFileSync(join(dir, 'index.md'), 'utf8');
  errors.push(...validateMarkdown(body, { fileName: `${slug}/index.md`, imageNames: images, demoNames }));
  for (const [lang, md] of Object.entries(translations)) {
    errors.push(...validateMarkdown(md, { fileName: `${slug}/index.${lang}.md`, imageNames: images, demoNames }));
  }

  // Formulas must typeset; diagrams are rendered (and checked) by the build, in a browser.
  for (const [file, md] of [['index.md', body], ...Object.entries(translations).map(([l, t]) => [`index.${l}.md`, t])]) {
    errors.push(...checkMath(md, `${slug}/${file}`));
    for (const d of findDiagrams(md)) if (d.length > MAX_DIAGRAM) errors.push(`${slug}/${file}: a diagram can be at most ${MAX_DIAGRAM} characters long.`);
  }

  // `demo` is the first demo's code, kept so "does this entry have a demo?" stays simple.
  const demo = demos[0]?.code || null;
  return { entry: { slug, meta: meta || {}, body, translations, demo, demos, images }, errors };
}
