// Learning paths: ordered routes through entries, one YAML file each in paths/.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import { isValidSlug, validatePath } from './rules.mjs';
import { ROOT } from './entries.mjs';

export const PATHS_DIR = join(ROOT, 'paths');

/** Load every path. Returns { paths: [{ slug, title, summary, steps }], errors }. */
export function loadPaths() {
  const paths = [];
  const errors = [];
  if (!existsSync(PATHS_DIR)) return { paths, errors };
  for (const file of readdirSync(PATHS_DIR).sort()) {
    if (!file.endsWith('.yml')) {
      errors.push(`paths/${file}: only .yml files belong in paths/.`);
      continue;
    }
    const slug = file.slice(0, -4);
    const name = `paths/${file}`;
    if (!isValidSlug(slug)) {
      errors.push(`${name}: the file name must be a slug (lowercase letters, digits and single dashes).`);
      continue;
    }
    let data;
    try {
      data = YAML.parse(readFileSync(join(PATHS_DIR, file), 'utf8'));
    } catch (e) {
      errors.push(`${name}: not valid YAML (${e.message.split('\n')[0]}).`);
      continue;
    }
    const errs = validatePath(data, name);
    if (errs.length) errors.push(...errs);
    else paths.push({ slug, ...data });
  }
  return { paths, errors };
}
