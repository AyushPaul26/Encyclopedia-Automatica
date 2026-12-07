#!/usr/bin/env node
// Load one entry's demo in headless Chromium, exercise its controls, and report evidence.
//
//   npm run build
//   node .agents/skills/grade-demo/probe.mjs <slug> [outDir] [--demo=<name>]
//
// --demo picks one of the entry's demos: `main` for demo.js (the default), `<name>` for
// demo-<name>.js. Writes screenshots to outDir (default ./demo-probe/<slug>/ or <slug>-<name>/) and prints a JSON report:
// console errors, blocked requests, frame rate, whether the canvas is blank or animated,
// and what each control did. Set CHROME_PATH to use an installed Chrome.

import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { chromium } from 'playwright';

const argv = process.argv.slice(2);
const demoArg = (argv.find((a) => a.startsWith('--demo=')) || '').slice(7) || null;
const [slug, outArg] = argv.filter((a) => !a.startsWith('--'));
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug || '') || (demoArg && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(demoArg))) {
  console.error('usage: probe.mjs <slug> [outDir] [--demo=<name>]');
  process.exit(2);
}
const DIST = resolve('dist');
const OUT = resolve(outArg || join('demo-probe', demoArg && demoArg !== 'main' ? `${slug}-${demoArg}` : slug));
if (!existsSync(join(DIST, 'entries', slug, 'index.html'))) {
  console.error(`dist/entries/${slug}/ not found. Run "npm run build" first.`);
  process.exit(2);
}
mkdirSync(OUT, { recursive: true });

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  let f = join(DIST, p);
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  if (!f.startsWith(DIST) || !existsSync(f)) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream' }).end(readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const report = { slug, errors: [], blockedRequests: [], screenshots: [], controls: [] };

async function probeAt(width, label) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.on('console', (m) => m.type() === 'error' && report.errors.push(`[${label}] ${m.text()}`));
  page.on('pageerror', (e) => report.errors.push(`[${label}] ${e.message}`));
  page.on('requestfailed', (r) => !r.url().startsWith(origin) && report.blockedRequests.push(r.url()));
  await page.goto(`${origin}/entries/${slug}/`, { waitUntil: 'load', timeout: 15000 });
  await page.waitForTimeout(1500);
  const frameEl = await page.$(demoArg ? `#demo-${demoArg} iframe.demo-frame` : 'iframe.demo-frame');
  if (!frameEl) {
    report.errors.push(`[${label}] no ${demoArg ? `"${demoArg}" ` : ''}demo iframe on the page`);
    await page.close();
    return null;
  }
  const frame = await frameEl.contentFrame();
  const shot = async (name) => {
    const path = join(OUT, `${label}-${name}.png`);
    await frameEl.screenshot({ path });
    report.screenshots.push(path);
  };
  await shot('0-initial');
  return { page, frame, frameEl, shot };
}

const canvasStats = (frame) =>
  frame.evaluate(() => {
    const c = document.getElementById('demo');
    if (!c) return null;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let sum = 0, sum2 = 0, n = 0, hash = 0;
    for (let i = 0; i < d.length; i += 4 * 97) {
      const v = d[i] + d[i + 1] + d[i + 2];
      sum += v; sum2 += v * v; n++;
      hash = (hash * 31 + v) | 0;
    }
    const mean = sum / n;
    return { variance: sum2 / n - mean * mean, hash };
  });

const desktop = await probeAt(1100, 'desktop');
if (desktop) {
  const { frame, shot } = desktop;
  const a = await canvasStats(frame);
  await frame.waitForTimeout(1000);
  const b = await canvasStats(frame);
  report.canvas = a ? { blank: a.variance < 4, animatesOnItsOwn: a.hash !== b.hash } : 'missing';

  report.fps = await frame.evaluate(
    () =>
      new Promise((done) => {
        let frames = 0, worst = 0, last = performance.now();
        const start = last;
        const tick = (t) => {
          frames++;
          worst = Math.max(worst, t - last);
          last = t;
          if (t - start < 2000) requestAnimationFrame(tick);
          else done({ fps: Math.round((frames * 1000) / (t - start)), worstFrameMs: Math.round(worst) });
        };
        requestAnimationFrame(tick);
      }),
  );

  // Exercise every control once.
  const controls = await frame.$$('#controls button, #controls input, #controls select');
  report.controlCount = controls.length;
  for (let i = 0; i < Math.min(controls.length, 20); i++) {
    const c = controls[i];
    const info = await c.evaluate((el) => ({ tag: el.tagName.toLowerCase(), type: el.type || '', label: (el.textContent || el.closest('label')?.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40), min: el.min, max: el.max }));
    const before = await canvasStats(frame);
    const errorsBefore = report.errors.length;
    try {
      if (info.tag === 'button' || info.type === 'checkbox') await c.click({ timeout: 2000 });
      else if (info.type === 'range') {
        await c.evaluate((el) => { el.value = el.max; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
        await frame.waitForTimeout(400);
        await c.evaluate((el) => { el.value = el.min; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
      }
      await frame.waitForTimeout(600);
    } catch (e) {
      report.errors.push(`control "${info.label}" could not be used: ${e.message.split('\n')[0]}`);
    }
    const after = await canvasStats(frame);
    report.controls.push({ ...info, changedCanvas: before && after ? before.hash !== after.hash : null, causedErrors: report.errors.length > errorsBefore });
    await shot(`${String(i + 1).padStart(2, '0')}-${info.type || info.tag}`);
  }

  // Click on the canvas itself.
  const box = await desktop.frameEl.boundingBox();
  await desktop.page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.4);
  await frame.waitForTimeout(800);
  await shot('zz-after-canvas-click');
  await desktop.page.close();
}

const mobile = await probeAt(390, 'mobile');
if (mobile) await mobile.page.close();

await browser.close();
server.close();
console.log(JSON.stringify(report, null, 2));
