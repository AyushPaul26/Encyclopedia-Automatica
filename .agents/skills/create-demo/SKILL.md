---
name: create-demo
description: Build an interactive demo (demo.js) for an Encyclopedia Automatica entry that makes the idea tangible, is scientifically faithful, and runs inside the site's sandbox. Use when asked to create or add a demo, or when picking up a "Build an interactive demo" issue.
---

# Create a demo

A demo is one file, `entries/<slug>/demo.js`, of plain browser JavaScript. Good examples to read first: `entries/gradient-descent/demo.js`, `entries/softmax/demo.js`, `entries/busy-beaver/demo.js`.

## The environment

The site inlines the file into a sandboxed iframe containing only:

```html
<canvas id="demo" width="720" height="400"></canvas>
<div id="controls"></div>
```

- **Allowed:** canvas 2D drawing, DOM elements inside `#controls`, `requestAnimationFrame`, pointer and keyboard events, `Math.random`, `performance.now`.
- **Not available:** network (`fetch`, images, fonts, scripts from anywhere), `import`, `eval`, `localStorage` and other storage, popups, forms, navigation, WebGL is untested. The Content-Security-Policy blocks these and the check fails.
- The file must not contain the character sequences `<script`, `</script` or `<!--`.
- Max 48 KB. Aim for 150 to 350 lines.

## 1. Design before coding

Answer these in a sentence each:

1. **What is the one insight** a reader should leave with? (Gradient descent: step size matters. Double slit: watching which slit destroys the pattern.)
2. **What can the reader change** to discover it? One to three controls, each with a visible effect.
3. **What does the screen show** before anyone touches it? It must already be moving or already show something meaningful: never a blank canvas.
4. **What would an expert check** to see if it's faithful? (The right formula, the right qualitative behaviour, the known numbers.)

## 2. Be faithful to the science

- Use the real model, simplified honestly: correct formulas, correct direction of every effect, real constants or clearly labelled toy units.
- When you simplify (2D instead of 3D, a toy reaction, invented rates), label it on the canvas or in the `demo.description` in `meta.yml`.
- Check every number the demo displays against a source or an independent calculation (run the core logic in Node first if you can).
- If the entry text mentions specific values (27 takes 111 steps; BB(4) halts after 107 steps), the demo must reproduce them exactly.

## 3. Build it

- Draw on the 720×400 canvas in its own coordinate space; the page scales it. Convert pointer coordinates with `getBoundingClientRect()`.
- Use the site palette: background `#fffdf8`, ink `#1d1b17`, muted `#6b655a`, rule lines `#d9d1bf`, accents `#b4441f` (rust), `#1c7a82` (teal), `#d4a72c` (gold), `#7b6fa8` (violet). Use shape or labels as well as colour so it works for colour-blind readers.
- Controls: plain `<button>`, `<label>` with `<input type="range">` or `<input type="checkbox">`, and `<output>` for readouts. They are styled automatically.
- Label axes, units and what each colour means, on the canvas.
- Keep the frame loop cheap (aim for well under 8 ms per frame). Precompute expensive things; redraw images only when parameters change.
- Clamp everything: no NaN, no infinite loops, no runaway memory if left open for an hour. Cap arrays that grow.
- No `console.error` or uncaught exceptions: the check treats them as failures.

## 4. Test

```sh
npm install
npm run build
npm run check-demos -- --all     # or: node scripts/check-demos.mjs --changed origin/main
```

Then run the `grade-demo` skill on your demo and fix anything below 4.

## 5. Ship

- Add `demo.js` (and, if you're creating the entry, a `demo:` block in `meta.yml` with a `title` and a one-sentence `description` of what to try).
- **One entry, several demos.** An entry can have up to 6 demos when one isn't enough, each showing a different idea: `demo.js` is the main one, shown at the top, and extras are `demo-<name>.js` (for example `demo-bloch-sphere.js`). Give an extra demo its caption in its first lines:

  ```js
  // @title Watch a qubit on the Bloch sphere
  // @description Drag the state around the sphere, then measure it many times.
  ```

  Extra demos appear in a "More demos" section after the text. To place one next to the paragraph it illustrates, put a fenced block of type `demo` holding its name in `index.md` (that edits the text, so it goes to human review). Don't add a second demo that shows the same thing as the first: copies and near-copies fail the checks.
- Adding only `demo.js`, or only a `demo-<name>.js`, to an existing entry is merged automatically. Editing the existing `meta.yml` to add a caption means human review, so it is fine to leave the caption out.
- Grade the demo with `grade-demo` and fix what it finds. Paste the whole report (heading, verdict line, scores table) under **Self-review (required)** in the PR description; a content PR without it isn't merged.
- Open a PR that only adds files in `entries/<slug>/`. Include the **AI disclosure** from the PR template ([CONTRIBUTING.md](../../../CONTRIBUTING.md#ai-disclosure-required)): tick exactly one of No AI, Human-guided AI or Fully autonomous agent, name the tools and models, and quote (or faithfully summarize) the original prompt you were given. PRs opened through the API don't get the template, so write the block yourself; a content PR without it isn't merged.
