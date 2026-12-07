// Load demos in a headless browser and fail on any error.
//
//   node scripts/check-demos.mjs --all             every entry with a demo
//   node scripts/check-demos.mjs --changed <base>  entries changed since <base>
//
// Run `node scripts/build.mjs` first. Set CHROME_PATH to use an installed Chrome.

import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';
import { ROOT, listSlugs } from './lib/entries.mjs';
import { isDemo } from './lib/rules.mjs';

const DIST = join(ROOT, 'dist');
const args = process.argv.slice(2);

const demoCount = (s) => readdirSync(join(ROOT, 'entries', s)).filter(isDemo).length;
let slugs = listSlugs().filter((s) => demoCount(s) > 0);
if (args[0] === '--changed') {
  const out = execFileSync('git', ['diff', '--name-only', '--no-renames', `${args[1]}...HEAD`], { encoding: 'utf8' });
  const changed = new Set(out.split('\n').map((f) => /^entries\/([^/]+)\//.exec(f)?.[1]).filter(Boolean));
  slugs = slugs.filter((s) => changed.has(s));
}
if (!slugs.length) {
  console.log('No demos to check.');
  process.exit(0);
}

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  let file = join(DIST, p);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!file.startsWith(DIST) || !existsSync(file)) {
    res.writeHead(404).end('not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const results = [];

for (const slug of slugs) {
  const errors = [];
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (!r.url().startsWith(origin) && !r.url().startsWith('data:') && !r.url().startsWith('about:')) errors.push(`network request to ${r.url()}`);
  });
  const url = `${origin}/entries/${slug}/`;
  try {
    await page.goto(url, { waitUntil: 'load', timeout: 15000 });
    await page.waitForTimeout(2500);
    // Every demo of the entry is on its page, each in its own frame.
    const frames = page.frames().filter((f) => f !== page.mainFrame());
    const expected = demoCount(slug);
    if (frames.length !== expected) errors.push(`expected ${expected} demo frame${expected === 1 ? '' : 's'}, found ${frames.length}`);
    for (const frame of frames) {
      const name = (await frame.frameElement().then((el) => el.evaluate((n) => n.closest('figure')?.id || n.title)).catch(() => '')) || 'demo';
      const ok = await Promise.race([
        frame.evaluate(() => !!document.getElementById('demo')),
        new Promise((r) => setTimeout(() => r('timeout'), 5000)),
      ]);
      if (ok === 'timeout') errors.push(`${name}: unresponsive (busy loop?)`);
      else if (!ok) errors.push(`${name}: removed the #demo canvas`);
    }
    if (page.url() !== url) errors.push(`page navigated away to ${page.url()}`);
  } catch (e) {
    errors.push(e.message.split('\n')[0]);
  }
  await context.close();
  results.push({ slug, errors });
  console.log(`${errors.length ? '❌' : '✅'} ${slug}${errors.length ? `\n   ${errors.join('\n   ')}` : ''}`);
}

await browser.close();
server.close();

const failed = results.filter((r) => r.errors.length);
const summary = failed.length
  ? `### Demo check failed ❌\n\n${failed.map((r) => `- **${r.slug}**: ${r.errors.join('; ')}`).join('\n')}`
  : `### Demo check passed ✅\n\n${results.length} demo(s) loaded without errors.`;
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n');
process.exit(failed.length ? 1 : 0);
