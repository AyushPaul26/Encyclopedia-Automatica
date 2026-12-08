// Backpropagation on a tiny network: 2 inputs, 2 hidden sigmoid units and 1 sigmoid output unit,
// trained on a single example with the loss E = 1/2 (y - t)^2, the loss used in Rumelhart, Hinton and
// Williams (1986). Nine adjustable numbers: six weights and three biases.
//
// Forward:   z = sum(w * input) + b,  a = sigmoid(z)
// Backward:  delta_output = (y - t) * y * (1 - y)          (delta = dE/dz, the "error signal")
//            delta_hidden = delta_output * v * h * (1 - h)  (v: weight from that hidden unit to the output)
//            dE/dw = delta of the unit the weight feeds * the value it carries, dE/db = delta
// Check:     every gradient is compared with a central finite difference of E, (E(p+e) - E(p-e)) / 2e,
//            which needs two extra forward passes per parameter.
//
// Simplifications, all stated in the entry: one training example instead of a dataset, and a network far
// smaller than any useful one. The numbers in the labels, the table and the status line are computed from the
// same values that the code uses; the canvas text is only a picture of them.

const canvas = document.getElementById('demo');
const ctx = canvas.getContext('2d');
const controls = document.getElementById('controls');

const INK = '#1d1b17', MUTED = '#6b655a', RULE = '#d9d1bf', RUST = '#b4441f', TEAL = '#1c7a82', VIOLET = '#7b6fa8', PAPER = '#fffdf8';
const FONT = 'system-ui, sans-serif';
const calmMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- The model ----------

// Parameter order: [x1 to h1, x2 to h1, h1 bias, x1 to h2, x2 to h2, h2 bias, h1 to y, h2 to y, y bias]
const NAMES = ['x1 → h1 weight', 'x2 → h1 weight', 'h1 bias', 'x1 → h2 weight', 'x2 → h2 weight', 'h2 bias', 'h1 → y weight', 'h2 → y weight', 'y bias'];
const START = [0.5, -0.4, 0.1, 0.3, 0.8, -0.2, 0.7, -0.6, 0.1];
const N = START.length;
const EPS = 1e-5;
const HISTORY_MAX = 400;

const sigmoid = (z) => 1 / (1 + Math.exp(-z));

function forward(p, x1, x2, t) {
  const zA = p[0] * x1 + p[1] * x2 + p[2], zB = p[3] * x1 + p[4] * x2 + p[5];
  const hA = sigmoid(zA), hB = sigmoid(zB);
  const y = sigmoid(p[6] * hA + p[7] * hB + p[8]);
  return { hA, hB, y, E: 0.5 * (y - t) * (y - t) };
}

function backward(p, f, x1, x2, t) {
  const dy = (f.y - t) * f.y * (1 - f.y);
  const dA = dy * p[6] * f.hA * (1 - f.hA), dB = dy * p[7] * f.hB * (1 - f.hB);
  return { dy, dA, dB, g: [dA * x1, dA * x2, dA, dB * x1, dB * x2, dB, dy * f.hA, dy * f.hB, dy] };
}

function finiteDifferences(p, x1, x2, t) {
  const out = [];
  for (let i = 0; i < N; i++) {
    const up = p.slice(), down = p.slice();
    up[i] += EPS; down[i] -= EPS;
    out.push((forward(up, x1, x2, t).E - forward(down, x1, x2, t).E) / (2 * EPS));
  }
  return out;
}

function rng(seed) { // small seeded generator (mulberry32), so that "new weights" are repeatable
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- State ----------

const s = {
  p: START.slice(), x1: 1, x2: 0.5, t: 0.9, rate: 1,
  f: null, b: null, fd: null, stage: 0, reveal: 0, // stage 0: forward pass shown; stage 1: backward pass shown
  history: [], updates: 0, seed: 0, note: '', before: null,
};
let animation = 0; // id of the running backward-pass animation, 0 if none

const f4 = (v) => v.toFixed(4);
const f2 = (v) => v.toFixed(2);
const signed = (v, d) => { const body = Math.abs(v).toFixed(d); return (v < 0 && Number(body) !== 0 ? '\u2212' : '') + body; }; // no minus sign on a value that rounds to zero
const sgn1 = (v) => signed(v, 1);
const sgn = (v) => signed(v, 2);
const fg = (v) => (v !== 0 && Math.abs(v) < 1e-4 ? v.toExponential(2) : v.toFixed(4)); // one format for every gradient shown
const fgs = (v) => fg(v).replace('-', '\u2212');

// ---------- Controls ----------

function addSlider(text, min, max, step, value, format, onInput) {
  const input = Object.assign(document.createElement('input'), { type: 'range', min: String(min), max: String(max), step: String(step), value: String(value) });
  const out = Object.assign(document.createElement('output'), { value: format(value) });
  const label = document.createElement('label');
  label.append(text + ' ', input, out);
  input.addEventListener('input', () => { out.value = format(Number(input.value)); onInput(Number(input.value)); });
  controls.append(label);
  return { input, out };
}
function addButton(text, onClick) {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text });
  b.addEventListener('click', onClick);
  controls.append(b);
  return b;
}

const x1Slider = addSlider('Input x1', -1, 1, 0.1, s.x1, sgn1, (v) => { s.x1 = v; inputsChanged(); });
const x2Slider = addSlider('Input x2', -1, 1, 0.1, s.x2, sgn1, (v) => { s.x2 = v; inputsChanged(); });
const tSlider = addSlider('Target t', 0, 1, 0.05, s.t, (v) => v.toFixed(2), (v) => { s.t = v; inputsChanged(); });
const rateSlider = addSlider('Learning rate', 0.1, 5, 0.1, s.rate, (v) => v.toFixed(1), (v) => { s.rate = v; });
const backBtn = addButton('1. Backward pass', () => startBackward());
const updateBtn = addButton('2. Update weights', () => applyUpdate());
const trainBtn = addButton('Train 100 updates', () => train(100));
const resetBtn = addButton('New random weights', () => newWeights());

const status = document.createElement('output');
status.setAttribute('aria-live', 'polite');
status.style.flexBasis = '100%';
controls.append(status);

const box = document.createElement('details');
box.open = true;
box.style.flexBasis = '100%';
const boxTitle = document.createElement('summary');
boxTitle.textContent = 'The nine numbers: value, backpropagation gradient, finite-difference check';
const table = document.createElement('table');
table.style.fontSize = '14px';
table.innerHTML = '<thead><tr><th scope="col">Parameter</th><th scope="col">Value</th><th scope="col">Backprop gradient</th><th scope="col">Finite-difference estimate</th></tr></thead>';
const tbody = document.createElement('tbody');
const cells = NAMES.map((name) => {
  const tr = document.createElement('tr');
  const th = Object.assign(document.createElement('th'), { textContent: name });
  th.scope = 'row';
  const tds = [0, 1, 2].map(() => document.createElement('td'));
  tr.append(th, ...tds);
  tbody.append(tr);
  return tds;
});
table.append(tbody);
box.append(boxTitle, table);
controls.append(box);

// Hide the controls until the frame has a width: the page sizes the frame from its first height report.
controls.style.display = 'none';
function revealWhenSized() {
  if (canvas.getBoundingClientRect().width > 0) { controls.style.display = ''; return; }
  requestAnimationFrame(revealWhenSized);
}
revealWhenSized();

// ---------- Actions (each runs once per click or input, never per frame) ----------

function recompute() {
  s.f = forward(s.p, s.x1, s.x2, s.t);
  s.b = backward(s.p, s.f, s.x1, s.x2, s.t);
  s.fd = null;
}

function stopAnimation() { animation = 0; }

function resetHistory() {
  s.history = [s.f.E];
  s.updates = 0;
}

function inputsChanged() {
  stopAnimation();
  recompute();
  s.stage = 0; s.reveal = 0; s.note = '';
  s.history = [s.f.E]; s.updates = 0; // a new example is a new loss curve
  refresh();
}

function newWeights() {
  stopAnimation();
  s.seed++;
  const r = rng(s.seed * 7919 + 17);
  s.p = START.map(() => Math.round((r() * 2 - 1) * 100) / 100);
  recompute();
  s.stage = 0; s.reveal = 0; s.note = '';
  resetHistory();
  refresh();
}

function startBackward() {
  if (s.stage === 1 || animation) return;
  s.fd = finiteDifferences(s.p, s.x1, s.x2, s.t);
  if (calmMotion) { s.stage = 1; s.reveal = 4; refresh(); return; }
  const id = animation = Date.now() + Math.random();
  const t0 = performance.now();
  s.stage = 1; s.reveal = 0; s.note = '';
  refresh();
  const tick = (now) => {
    if (animation !== id) return;
    const level = Math.min(4, Math.floor((now - t0) / 350) + 1); // output signal, output weights, hidden signals, hidden weights
    if (level !== s.reveal) { s.reveal = level; drawCanvas(); }
    if (now - t0 < 1400) requestAnimationFrame(tick);
    else { animation = 0; s.reveal = 4; refresh(); }
  };
  requestAnimationFrame(tick);
}

function step() { // one weight update from the current gradient; returns the loss before and after
  const before = s.f.E;
  for (let i = 0; i < N; i++) s.p[i] -= s.rate * s.b.g[i];
  recompute();
  s.updates++;
  s.history.push(s.f.E);
  if (s.history.length > HISTORY_MAX) s.history.shift();
  return before;
}

function applyUpdate() {
  if (s.stage !== 1 || animation) return;
  const before = step();
  s.stage = 0; s.reveal = 0;
  s.note = `Update ${s.updates}: loss ${f4(before)} → ${f4(s.f.E)} with learning rate ${s.rate.toFixed(1)}.` + (s.f.E > before ? ' The loss went up: the step was too large.' : '');
  refresh();
}

function train(n) {
  if (animation) return;
  const before = s.f.E;
  for (let k = 0; k < n; k++) step();
  s.stage = 0; s.reveal = 0;
  s.note = `After ${s.updates} updates in total: loss ${f4(before)} → ${f4(s.f.E)} over the last ${n}, learning rate ${s.rate.toFixed(1)}.` + (s.f.E > before ? ' The loss went up: try a smaller learning rate.' : '');
  refresh();
}

// ---------- Text for the page and screen readers ----------

function refresh() {
  const f = s.f;
  const rows = s.stage === 1 && s.reveal >= 4;
  for (let i = 0; i < N; i++) {
    cells[i][0].textContent = signed(s.p[i], 4);
    cells[i][1].textContent = rows ? fgs(s.b.g[i]) : '–';
    cells[i][2].textContent = rows ? fgs(s.fd[i]) : '–';
  }
  let text = `Output y = ${f4(f.y)}, target t = ${f2(s.t)}, loss E = ${f4(f.E)}.`;
  if (s.stage === 0) {
    text += s.note ? ' ' + s.note : ' Forward pass done. Press “Backward pass”.';
  } else if (rows) {
    let worst = 0;
    for (let i = 0; i < N; i++) worst = Math.max(worst, Math.abs(s.b.g[i] - s.fd[i]));
    text += ` Backward pass done: output signal δ = ${fgs(s.b.dy)}. Largest difference between backpropagation and the finite-difference estimate: ${worst.toExponential(1).replace('-', '\u2212')}.`
      + ` Backpropagation took one forward and one backward pass; the check took ${2 * N} extra forward passes. Press “Update weights”.`;
  } else {
    text += ' Running the backward pass…';
  }
  status.value = text;
  backBtn.disabled = s.stage === 1;
  updateBtn.disabled = !rows;
  const parts = [`Network with two inputs, two hidden sigmoid units and one sigmoid output unit. Inputs x1 = ${sgn1(s.x1)}, x2 = ${sgn1(s.x2)}; hidden outputs ${f4(f.hA)} and ${f4(f.hB)}; output y = ${f4(f.y)}; target ${f2(s.t)}; loss ${f4(f.E)}.`];
  if (rows) parts.push(`Backward pass shown: output signal ${fgs(s.b.dy)}, hidden signals ${fgs(s.b.dA)} and ${fgs(s.b.dB)}. Gradients: ${NAMES.map((n, i) => `${n} ${fgs(s.b.g[i])}`).join('; ')}.`);
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', parts.join(' '));
  drawCanvas();
}

// ---------- Drawing ----------

function text(str, x, y, size, color, align = 'left', weight = 400, halo = false) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  if (halo) { // a paper-coloured plate behind the text, so that lines under it do not cut through the letters
    const w = ctx.measureText(str).width, left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    ctx.fillStyle = PAPER;
    ctx.fillRect(left - 3, y - size + 1, w + 6, size + 3);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

const NODE = { x1: [90, 105], x2: [90, 235], hA: [360, 105], hB: [360, 235], y: [620, 170] };
const EDGES = [
  { a: 'x1', b: 'hA', i: 0, at: 0.58, level: 4 }, { a: 'x2', b: 'hA', i: 1, at: 0.27, level: 4 },
  { a: 'x1', b: 'hB', i: 3, at: 0.27, level: 4 }, { a: 'x2', b: 'hB', i: 4, at: 0.58, level: 4 },
  { a: 'hA', b: 'y', i: 6, at: 0.5, level: 2 }, { a: 'hB', b: 'y', i: 7, at: 0.5, level: 2 },
];

function drawCanvas() {
  const f = s.f, showing = s.stage === 1;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  text('inputs', 90, 44, 15, MUTED, 'center', 700);
  text('hidden units (sigmoid)', 360, 44, 15, MUTED, 'center', 700);
  text('output (sigmoid)', 620, 44, 15, MUTED, 'center', 700);
  text(showing ? '← backward: error signals δ and gradients' : 'forward: values flow →', 710, 22, 15, showing ? VIOLET : TEAL, 'right', 700);
  text(`target t = ${f2(s.t)}   loss E = ${f4(f.E)}`, 18, 22, 15, INK, 'left', 700);

  // connections: colour and dash show the sign of the weight, width its size
  for (const e of EDGES) {
    const [ax, ay] = NODE[e.a], [bx, by] = NODE[e.b], w = s.p[e.i];
    ctx.strokeStyle = w >= 0 ? TEAL : RUST;
    ctx.lineWidth = 1 + Math.min(5, Math.abs(w) * 3);
    ctx.setLineDash(w >= 0 ? [] : [8, 5]);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const e of EDGES) {
    const [ax, ay] = NODE[e.a], [bx, by] = NODE[e.b];
    const lx = ax + (bx - ax) * e.at, ly = ay + (by - ay) * e.at;
    text(`w = ${sgn(s.p[e.i])}`, lx, ly - 3, 14, INK, 'center', 400, true);
    if (showing && s.reveal >= e.level) text(`dE/dw = ${fgs(s.b.g[e.i])}`, lx, ly + 14, 13, VIOLET, 'center', 700, true);
  }

  // units
  const units = [['x1', sgn1(s.x1), null], ['x2', sgn1(s.x2), null], ['hA', f2(f.hA), 2], ['hB', f2(f.hB), 5], ['y', f2(f.y), 8]];
  for (const [id, label, bi] of units) {
    const [x, y] = NODE[id];
    ctx.beginPath(); ctx.arc(x, y, 27, 0, Math.PI * 2);
    ctx.fillStyle = PAPER; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    text(label, x, y + 5, 15, INK, 'center', 700);
    const name = { x1: 'x1', x2: 'x2', hA: 'h1', hB: 'h2', y: 'y' }[id];
    text(bi === null ? name : `${name}   bias ${sgn(s.p[bi])}`, x, y - 36, 13, MUTED, 'center', 400, true);
  }
  if (showing) {
    const d = { hA: [s.b.dA, 3], hB: [s.b.dB, 3], y: [s.b.dy, 1] };
    for (const id of Object.keys(d)) {
      if (s.reveal < d[id][1]) continue;
      const [x, y] = NODE[id];
      text(`δ = ${fgs(d[id][0])}`, x, y + 48, 14, VIOLET, 'center', 700, true);
    }
  }

  // legend and the loss curve
  text('solid teal: positive weight   dashed rust: negative weight   thickness: size of the weight', 18, 300, 13, MUTED);
  drawLoss();
}

function drawLoss() {
  const left = 78, right = 700, top = 330, bottom = 390;
  text(`Loss E after each update (${s.updates} update${s.updates === 1 ? '' : 's'} so far${s.updates >= HISTORY_MAX ? `; the last ${HISTORY_MAX} are drawn` : ''})`, 18, 322, 14, INK, 'left', 700);
  ctx.strokeStyle = RULE; ctx.lineWidth = 1;
  ctx.strokeRect(left, top, right - left, bottom - top);
  const h = s.history;
  const max = Math.max(...h, 1e-12);
  text(f4(max), left - 6, top + 10, 12, MUTED, 'right');
  text('0', left - 6, bottom, 12, MUTED, 'right');
  ctx.strokeStyle = RUST; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < h.length; i++) {
    const x = h.length === 1 ? left : left + (right - left) * i / (h.length - 1);
    const y = bottom - (bottom - top) * (h[i] / max);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  if (h.length === 1) {
    ctx.fillStyle = RUST; ctx.beginPath(); ctx.arc(left, bottom - (bottom - top) * (h[0] / max), 4, 0, Math.PI * 2); ctx.fill();
    text('press “Update weights” or “Train” to see the loss fall', left + 14, top + 34, 13, MUTED);
  }
}

recompute();
s.history = [s.f.E];
refresh();
