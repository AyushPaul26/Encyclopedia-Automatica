// Math in Markdown, typeset with KaTeX at build time.
//
//   inline:   $e^{i\pi} + 1 = 0$
//   display:  $$ \sum_{i=1}^n x_i $$   (on its own lines), or a ```math fenced block
//
// A `$` only opens math when it is followed by a non-space, and only closes it when it
// is preceded by a non-space and not followed by a digit, so "$5 and $10" stays text.
// Write \$ for a literal dollar sign. KaTeX runs with trust off and expansion limits,
// so formulas can't add links, styles or HTML of their own.
import katex from 'katex';

const OPTIONS = { throwOnError: true, trust: false, strict: 'ignore', maxSize: 20, maxExpand: 1000, output: 'htmlAndMathml' };

export const INLINE_RE = /^\$(?![\s$])((?:\\[\s\S]|[^\\$\n])+?)(?<![\s\\])\$(?!\d)/;
export const BLOCK_RE = /^\$\$[ \t]*\n?([\s\S]+?)\n?[ \t]*\$\$[ \t]*(?:\n|$)/;

export function renderTex(tex, displayMode) {
  return katex.renderToString(tex, { ...OPTIONS, displayMode });
}

/** Render, or return an inline error marker instead of throwing (the validator reports the error). */
export function renderTexSafe(tex, displayMode, esc) {
  try {
    return renderTex(tex, displayMode);
  } catch (e) {
    return `<code class="math-error" title="${esc(e.message)}">${esc(tex)}</code>`;
  }
}

/** marked extensions for $…$ and $$…$$. `state.math` is set when a page uses math. */
export function mathExtensions(esc, state) {
  return [
    {
      name: 'mathBlock',
      level: 'block',
      start: (src) => src.match(/^\$\$/m)?.index,
      tokenizer(src) {
        const m = BLOCK_RE.exec(src);
        if (m) return { type: 'mathBlock', raw: m[0], text: m[1].trim() };
      },
      renderer(token) {
        state.math = true;
        return `<div class="math-display">${renderTexSafe(token.text, true, esc)}</div>\n`;
      },
    },
    {
      name: 'mathInline',
      level: 'inline',
      start(src) {
        for (let i = src.indexOf('$'); i !== -1; i = src.indexOf('$', i + 1)) if (src[i - 1] !== '\\') return i;
      },
      tokenizer(src) {
        const m = INLINE_RE.exec(src);
        if (m) return { type: 'mathInline', raw: m[0], text: m[1] };
      },
      renderer(token) {
        state.math = true;
        return renderTexSafe(token.text, false, esc);
      },
    },
  ];
}

/** Every formula in a Markdown text, for validation: [{ tex, display }]. Code is skipped. */
export function findMath(md) {
  const found = [];
  const text = String(md);
  const fence = /^```[ \t]*([\w-]*)[^\n]*\n([\s\S]*?)^```[ \t]*$/gm;
  let last = 0;
  const prose = [];
  for (const m of text.matchAll(fence)) {
    prose.push(text.slice(last, m.index));
    if (m[1] === 'math') found.push({ tex: m[2].trim(), display: true });
    last = m.index + m[0].length;
  }
  prose.push(text.slice(last));
  for (let chunk of prose) {
    chunk = chunk.replace(/`[^`\n]*`/g, ' ');
    for (const m of chunk.matchAll(/^\$\$[ \t]*\n?([\s\S]+?)\n?[ \t]*\$\$[ \t]*$/gm)) found.push({ tex: m[1].trim(), display: true });
    chunk = chunk.replace(/^\$\$[\s\S]+?\$\$[ \t]*$/gm, ' ');
    for (let i = 0; i < chunk.length; i++) {
      if (chunk[i] !== '$' || chunk[i - 1] === '\\') continue;
      const m = INLINE_RE.exec(chunk.slice(i));
      if (m) {
        found.push({ tex: m[1], display: false });
        i += m[0].length - 1;
      }
    }
  }
  return found;
}

/** Errors for formulas KaTeX can't typeset. */
export function checkMath(md, fileName) {
  const errors = [];
  for (const { tex } of findMath(md)) {
    try {
      renderTex(tex, false);
    } catch (e) {
      errors.push(`${fileName}: the formula \`${tex.length > 60 ? `${tex.slice(0, 57)}…` : tex}\` can't be typeset: ${e.message.replace(/^KaTeX parse error: /, '')}`);
    }
  }
  return errors;
}
