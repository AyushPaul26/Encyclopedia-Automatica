// Mermaid diagrams, rendered to SVG at build time in headless Chromium.
//
// Mermaid needs a real browser to measure text and lay out a diagram, so the build loads
// mermaid.min.js into a blank page once and renders every ```mermaid block there. Readers
// get plain inline SVG: no Mermaid, no script. It runs with securityLevel "strict" (labels
// are sanitised, click handlers are off) and HTML labels off, and any SVG that still
// contains script, event handlers or javascript: URLs is rejected.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const FENCE = /^```[ \t]*mermaid[ \t]*\n([\s\S]*?)^```[ \t]*$/gm;
export const MAX_DIAGRAM = 4000; // characters of Mermaid source per diagram

export const diagramId = (src) => `mmd-${createHash('sha256').update(src.trim()).digest('hex').slice(0, 10)}`;

/** Every ```mermaid block in a Markdown text. */
export function findDiagrams(md) {
  return [...String(md).matchAll(FENCE)].map((m) => m[1].trim());
}

const UNSAFE = /<script|\son[a-z]+\s*=|javascript:|<iframe|<object|<embed/i;

/**
 * Render diagrams. Returns Map(source → { svg } | { error }).
 * If no browser can be started, every diagram gets an error (callers decide whether that's fatal).
 */
export async function renderDiagrams(sources) {
  const out = new Map();
  const unique = [...new Set(sources.map((s) => s.trim()))];
  if (!unique.length) return out;
  let browser;
  try {
    const { chromium } = await import('playwright');
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  } catch (e) {
    const error = `diagrams need Chromium to render (run \`npx playwright install chromium\`): ${e.message.split('\n')[0]}`;
    for (const s of unique) out.set(s, { error });
    return out;
  }
  try {
    const page = await browser.newPage();
    await page.setContent('<!doctype html><html><body></body></html>');
    await page.addScriptTag({ content: readFileSync(require.resolve('mermaid/dist/mermaid.min.js'), 'utf8') });
    await page.evaluate(() => {
      window.mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        htmlLabels: false,
        flowchart: { htmlLabels: false, wrappingWidth: 240, nodeSpacing: 36, rankSpacing: 42, padding: 12, useMaxWidth: true },
        theme: 'base',
        themeVariables: {
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: '15px',
          primaryColor: '#f3ece0',
          primaryBorderColor: '#b4441f',
          primaryTextColor: '#1d1b17',
          lineColor: '#6b655a',
          secondaryColor: '#e3eef0',
          tertiaryColor: '#fffdf8',
        },
      });
    });
    for (const src of unique) {
      if (src.length > MAX_DIAGRAM) {
        out.set(src, { error: `a diagram can be at most ${MAX_DIAGRAM} characters long` });
        continue;
      }
      const result = await page.evaluate(
        async ({ id, src }) => {
          try {
            const { svg } = await window.mermaid.render(id, src);
            return { svg };
          } catch (e) {
            document.getElementById(`d${id}`)?.remove();
            return { error: String(e?.message || e).split('\n').slice(0, 3).join(' ') };
          }
        },
        { id: diagramId(src), src },
      );
      if (result.svg && UNSAFE.test(result.svg)) out.set(src, { error: 'the rendered diagram contained unsafe markup' });
      else out.set(src, result);
    }
  } finally {
    await browser.close();
  }
  return out;
}
