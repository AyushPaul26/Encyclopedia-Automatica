// A toy version of the search step in AlphaGo: one position, 12 candidate moves, and a tree search
// that chooses where to spend a fixed number of simulations.
//
// The selection rule is the one in the AlphaGo paper (Silver et al., 2016, Methods), applied to a
// single level of the tree: every simulation picks the move that maximises Q + u, where
//   u = c * P * sqrt(sum of all visits) / (1 + visits of this move),   with c = 5,
// P is the policy network's prior for the move and Q is the average result of the simulations so far
// (0 before the first). When the search ends, the most-visited move is the one to play.
//
// Simplifications, all labelled in the entry: the position is fixed and invented (each move has a hidden
// chance of winning); a "simulation" is one game played to the end, which comes out +1 (win) or -1
// (loss) with that chance, instead of a value-network and rollout mix; and the "policy network" is
// a softmax of the hidden win chances, made flatter or sharper by the first slider, not a trained net.

const canvas = document.getElementById('demo');
const ctx = canvas.getContext('2d');
const controls = document.getElementById('controls');

const LETTERS = 'ABCDEFGHIJKL';
const WIN = [0.40, 0.33, 0.62, 0.45, 0.28, 0.55, 0.38, 0.30, 0.43, 0.52, 0.35, 0.26]; // hidden win chances
const MOVES = WIN.length, BEST = 2, POOR = 4; // C is the best move; E is a poor one
const CPUCT = 5, SHARPNESS = 8, TRIALS = 300;

const INK = '#1d1b17', MUTED = '#6b655a', RULE = '#d9d1bf', RUST = '#b4441f', TEAL = '#1c7a82', VIOLET = '#7b6fa8';
const FONT = 'system-ui, sans-serif';
const calmMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- The model ----------

function rng(seed) { // a small seeded generator (mulberry32), so that results are repeatable
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The prior P: a softmax over the win chances, scaled by quality (0 = flat, 1 = sharpest). A misled
// policy has the best move and a poor move swapped, so it trusts the wrong one most.
function makePrior(quality, misled) {
  const score = WIN.slice();
  if (misled) { score[BEST] = WIN[POOR]; score[POOR] = WIN[BEST]; }
  const weights = score.map((s) => Math.exp(SHARPNESS * quality * s));
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => w / total);
}

// Runs one search and returns the order in which it chose moves (one entry per simulation).
function search(sims, prior, random) {
  const visits = new Array(MOVES).fill(0), wins = new Array(MOVES).fill(0);
  const order = [];
  for (let t = 0; t < sims; t++) {
    let pick = 0, top = -Infinity;
    for (let i = 0; i < MOVES; i++) {
      const q = visits[i] ? wins[i] / visits[i] : 0;
      const u = CPUCT * prior[i] * Math.sqrt(t) / (1 + visits[i]); // t = visits so far, over all moves
      // Ties (only at the very first simulation) go to the higher prior, then at random.
      const score = q + u + 1e-9 * prior[i] + 1e-12 * random();
      if (score > top) { top = score; pick = i; }
    }
    visits[pick]++;
    wins[pick] += random() < WIN[pick] ? 1 : -1;
    order.push(pick);
  }
  return order;
}

function mostVisited(order) {
  const counts = new Array(MOVES).fill(0);
  for (const m of order) counts[m]++;
  let best = 0;
  for (let i = 1; i < MOVES; i++) if (counts[i] > counts[best]) best = i;
  return { counts, best };
}

// One repeated search (seeded, so the same settings give the same answer): did it end on the best move?
function trial(sims, prior, seed, k) {
  return mostVisited(search(sims, prior, rng(seed * 1000 + k))).best === BEST;
}

// ---------- Controls ----------

const state = { seed: 1, order: [], counts: [], shown: 0, played: 0, rate: null, flatRate: null, prior: [], sims: 100, text1: '', text2: '' };
const flatCache = new Map(); // flat-prior success rates, by number of simulations and seed

function addSlider(text, min, max, step, value, format) {
  const input = Object.assign(document.createElement('input'), { type: 'range', min: String(min), max: String(max), step: String(step), value: String(value) });
  const out = Object.assign(document.createElement('output'), { value: format(value) });
  const label = document.createElement('label');
  label.append(text + ' ', input, out);
  input.addEventListener('input', () => { out.value = format(Number(input.value)); run(); });
  controls.append(label);
  return input;
}
const simsInput = addSlider('Simulations', 10, 1000, 10, 100, (v) => String(v));
const qualityInput = addSlider('Policy network quality', 0, 100, 10, 100, (v) => (v === 0 ? '0% (flat)' : v + '%'));
const misledBox = Object.assign(document.createElement('input'), { type: 'checkbox' });
misledBox.addEventListener('change', run);
const misledLabel = document.createElement('label');
misledLabel.append(misledBox, ' Policy trusts the wrong move');
const again = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Search again' });
again.addEventListener('click', () => { state.seed++; run(); });
const summary = document.createElement('output');
summary.setAttribute('aria-live', 'polite');
summary.style.flexBasis = '100%';
controls.append(misledLabel, again, summary);

// Hide the controls until the frame has a width: the page sizes the frame from its first height report.
const frameHasWidth = () => canvas.getBoundingClientRect().width > 0;
controls.style.display = 'none';
function revealWhenSized() {
  if (frameHasWidth()) { controls.style.display = ''; return; }
  requestAnimationFrame(revealWhenSized);
}
revealWhenSized();

// ---------- Running a search ----------

let animating = false, last = 0, job = 0;

function run() {
  const sims = Number(simsInput.value), quality = Number(qualityInput.value) / 100, misled = misledBox.checked;
  const prior = makePrior(quality, misled);
  const order = search(sims, prior, rng(state.seed * 7919 + 1));
  const { counts, best } = mostVisited(order);
  Object.assign(state, { sims, prior, order, counts, played: best, shown: calmMotion ? sims : 0, rate: null, flatRate: null });
  state.quality = quality;
  state.misled = misled;
  updateTable();
  startStats(sims, prior, quality);
  if (!animating) { animating = true; last = performance.now(); requestAnimationFrame(tick); }
  draw();
}

// The repeated searches take a few tens of milliseconds at most, so they run in small chunks that
// leave the page free, and a newer input cancels an older job. The summary is updated once, at the end.
function startStats(sims, prior, quality) {
  const id = ++job, seed = state.seed, flatKey = sims + ':' + seed;
  const flat = makePrior(0, false);
  let k = 0, hits = 0, flatHits = 0;
  const cachedFlat = flatCache.get(flatKey);
  const needFlat = quality > 0 && cachedFlat === undefined;
  const step = () => {
    if (id !== job) return;
    const stop = Math.min(TRIALS, k + 25);
    for (; k < stop; k++) {
      if (trial(sims, prior, seed, k)) hits++;
      if (needFlat && trial(sims, flat, seed, k)) flatHits++;
    }
    if (k < TRIALS) { setTimeout(step, 0); return; }
    state.rate = hits / TRIALS;
    if (quality === 0) state.flatRate = state.rate;
    else if (needFlat) state.flatRate = flatHits / TRIALS;
    else state.flatRate = cachedFlat;
    flatCache.set(flatKey, state.flatRate);
    if (flatCache.size > 200) flatCache.delete(flatCache.keys().next().value); // forget the oldest entry
    describe();
    draw();
  };
  setTimeout(step, 0);
}

const pct = (x) => Math.round(100 * x) + '%';

function describe() {
  const s = state, quality = s.quality, misled = s.misled;
  const verdict = s.played === BEST ? `the best move, ${LETTERS[BEST]}` : `not the best move (${LETTERS[BEST]})`;
  const policy = quality === 0 ? `a flat prior (no policy network)${misled ? ', which has nothing to mislead' : ''}` : `a policy network of quality ${pct(quality)}${misled ? ' that trusts the wrong move' : ''}`;
  s.text1 = `Plays move ${LETTERS[s.played]}: ${verdict}.`;
  s.text2 = quality === 0
    ? `Best move chosen in ${pct(s.rate)} of ${TRIALS} repeated searches.`
    : `Best move chosen in ${pct(s.rate)} of ${TRIALS} repeated searches; with a flat prior, ${pct(s.flatRate)}.`;
  const details = s.counts.map((n, i) => `${LETTERS[i]}: prior ${pct(s.prior[i])}, true win chance ${Math.round(100 * WIN[i])}%, ${n} visits`).join('; ');
  summary.value = `${s.sims} simulations with ${policy}. ${s.text1} ${s.text2}`;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `Toy tree search at one position. ${summary.value} Per move, ${details}. The best move is ${LETTERS[BEST]}.`);
}

// The same numbers as a real table, for screen readers and for small screens where canvas text shrinks.
const table = document.createElement('table');
const tableBox = document.createElement('details');
tableBox.style.flexBasis = '100%';
const tableTitle = document.createElement('summary');
tableTitle.textContent = 'Show the numbers for each move';
tableBox.append(tableTitle, table);
controls.append(tableBox);
function updateTable() {
  const rows = ['<tr><th scope="col">Move</th><th scope="col">Prior P</th><th scope="col">True win chance</th><th scope="col">Visits</th></tr>'];
  for (let i = 0; i < MOVES; i++) {
    rows.push(`<tr><th scope="row">${LETTERS[i]}${i === BEST ? ' (best)' : ''}</th><td>${pct(state.prior[i])}</td><td>${Math.round(100 * WIN[i])}%</td><td>${state.counts[i]} of ${state.sims}</td></tr>`);
  }
  table.innerHTML = rows.join('');
  table.style.fontSize = '14px';
}

// ---------- Drawing ----------

function text(str, x, y, size, color, align = 'left', weight = 400) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

const X0 = 110, COL = 50; // left edge of the first column, and the column width
const cx = (i) => X0 + COL * (i + 0.5);

function bars(values, base, scale, cap, color, labelOf, strong) {
  for (let i = 0; i < MOVES; i++) {
    const h = Math.min(cap, values[i] * scale);
    const isStrong = strong === i;
    ctx.fillStyle = isStrong ? RUST : color;
    ctx.fillRect(cx(i) - 16, base - h, 32, h);
    if (isStrong) { ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(cx(i) - 16, base - h, 32, h); }
    text(labelOf(values[i]), cx(i), base - h - 5, 16, isStrong ? RUST : INK, 'center', isStrong ? 700 : 400);
  }
  ctx.strokeStyle = RULE; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(X0, base + 0.5); ctx.lineTo(X0 + COL * MOVES, base + 0.5); ctx.stroke();
}

function draw() {
  const s = state, done = s.shown >= s.sims;
  const visible = new Array(MOVES).fill(0);
  for (let t = 0; t < Math.floor(s.shown); t++) visible[s.order[t]]++;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  text('Where does a search spend its simulations?', 18, 24, 17, INK, 'left', 700);
  text('12 candidate moves. Each simulation plays a game out: win (+1) or loss (-1).', 18, 46, 16, MUTED);

  text('Policy prior P: the network’s first guess', 18, 74, 16, VIOLET, 'left', 700);
  bars(s.prior, 146, 150, 46, VIOLET, (p) => pct(p), -1);

  const shownCount = Math.floor(s.shown);
  text(`Visits: share of the ${s.sims} simulations (${shownCount} done)`, 18, 168, 16, TEAL, 'left', 700);
  if (done) text(`most visited: ${LETTERS[s.played]}`, 710, 168, 16, RUST, 'right', 700);
  bars(visible.map((n) => n / s.sims), 288, 100, 100, TEAL, (v) => pct(v), done ? s.played : -1);

  text('move', X0 - 8, 310, 15, MUTED, 'right');
  text('true win %', X0 - 8, 332, 15, MUTED, 'right');
  for (let i = 0; i < MOVES; i++) {
    text(LETTERS[i], cx(i), 310, 16, INK, 'center', 700);
    text(Math.round(100 * WIN[i]) + '%', cx(i), 332, 15, i === BEST ? TEAL : MUTED, 'center', i === BEST ? 700 : 400);
  }
  text('▲ best', cx(BEST), 350, 15, TEAL, 'center', 700);

  text(done ? s.text1 : 'Searching…', 18, 372, 16, INK, 'left', 700);
  text(!done ? '' : s.rate === null ? 'Counting repeated searches\u2026' : s.text2, 18, 392, 16, MUTED);
}

function tick(now) {
  const s = state;
  s.shown = Math.min(s.sims, s.shown + (now - last) * s.sims / 1200); // the replay lasts about 1.2 seconds
  last = now;
  draw();
  if (s.shown < s.sims) requestAnimationFrame(tick); else animating = false;
}

run();
