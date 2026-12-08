// Hunt for the weights of a logic gate: one artificial neuron with two inputs, weights w1, w2 and a bias b.
// The weights are kept as whole tenths, so every sum z, every label and every verdict comes from the same exact integers.

const canvas = document.getElementById('demo');
const ctx = canvas.getContext('2d');
const controls = document.getElementById('controls');
const W = canvas.width;
const H = canvas.height;

const INK = '#1d1b17', MUTED = '#6b655a', RULE = '#d9d1bf', RUST = '#b4441f', TEAL = '#1c7a82', PAPER = '#fffdf8';

// The four input rows, in the order of the table.
const ROWS = [[0, 0], [1, 0], [0, 1], [1, 1]];
const GATES = {
  AND: { label: 'AND', target: [0, 0, 0, 1], solution: [10, 10, -15] },
  OR: { label: 'OR', target: [0, 1, 1, 1], solution: [10, 10, -5] },
  NAND: { label: 'NAND', target: [1, 1, 1, 0], solution: [-10, -10, 15] },
  XOR: { label: 'XOR', target: [0, 1, 1, 0], solution: [10, 10, -5] }, // best possible: 3 rows of 4
};
const START = [10, 10, -5]; // weights w1, w2 and bias b, in tenths

const state = { gate: 'AND', act: 'step', t: START.slice() };

const fmt = (tenths) => (tenths / 10).toFixed(1);
const sigmoid = (z) => 1 / (1 + Math.exp(-z));

// Everything the neuron does on the four rows, from the integer tenths.
function evaluate() {
  const [w1, w2, b] = state.t;
  const target = GATES[state.gate].target;
  const rows = ROWS.map(([x1, x2], i) => {
    const zt = (w1 * x1 + w2 * x2 + b) | 0; // z in tenths
    const z = zt / 10;
    const says = zt > 0 ? 1 : 0; // step: z > 0; sigmoid: output above 0.5, which is also z > 0
    const y = state.act === 'step' ? says : sigmoid(z);
    return { x1, x2, zt, z, y, says, want: target[i], ok: says === target[i] };
  });
  return { rows, correct: rows.filter((r) => r.ok).length };
}

// ---------------------------------------------------------------- canvas (decorative; the results are in the controls)

const PX = 40, PY = 20, S = 330; // plot square, covering x1 and x2 from -0.5 to 1.5
const LO = -0.5, HI = 1.5;
const px = (v) => PX + ((v - LO) / (HI - LO)) * S;
const py = (v) => PY + ((HI - v) / (HI - LO)) * S;

// Pale teal for output 0, pale rust for output 1, blended in 33 steps.
const PALETTE = Array.from({ length: 33 }, (_, i) => {
  const t = i / 32;
  const a = [207, 232, 234], c = [243, 205, 191];
  return `rgb(${a.map((v, k) => Math.round(v + (c[k] - v) * t)).join(',')})`;
});

function arrow(x0, y0, x1, y1, colour, width, dash) {
  const ang = Math.atan2(y1 - y0, x1 - x0);
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = width;
  ctx.setLineDash(dash || []);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1 - 6 * Math.cos(ang), y1 - 6 * Math.sin(ang));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - 10 * Math.cos(ang - 0.4), y1 - 10 * Math.sin(ang - 0.4));
  ctx.lineTo(x1 - 10 * Math.cos(ang + 0.4), y1 - 10 * Math.sin(ang + 0.4));
  ctx.closePath();
  ctx.fill();
}

function drawPlot(res) {
  const [w1t, w2t, bt] = state.t;
  const w1 = w1t / 10, w2 = w2t / 10, b = bt / 10;
  // Output of the neuron over the whole input plane.
  const N = 66, cell = S / N;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const x1 = LO + ((i + 0.5) / N) * (HI - LO);
      const x2 = HI - ((j + 0.5) / N) * (HI - LO);
      const z = w1 * x1 + w2 * x2 + b;
      const v = state.act === 'step' ? (z > 0 ? 1 : 0) : sigmoid(z);
      ctx.fillStyle = PALETTE[Math.round(v * 32)];
      ctx.fillRect(PX + i * cell, PY + j * cell, cell + 0.5, cell + 0.5);
    }
  }
  ctx.strokeStyle = RULE;
  ctx.lineWidth = 1;
  ctx.strokeRect(PX, PY, S, S);

  // The line z = 0, where the neuron changes its mind.
  ctx.save();
  ctx.beginPath();
  ctx.rect(PX, PY, S, S);
  ctx.clip();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  if (w2t !== 0) {
    ctx.moveTo(px(LO), py(-(w1 * LO + b) / w2));
    ctx.lineTo(px(HI), py(-(w1 * HI + b) / w2));
    ctx.stroke();
  } else if (w1t !== 0) {
    ctx.moveTo(px(-b / w1), PY);
    ctx.lineTo(px(-b / w1), PY + S);
    ctx.stroke();
  }
  ctx.restore();

  // The four input rows: filled disc = target 1, ring = target 0; tick or cross = does the neuron agree.
  res.rows.forEach((r) => {
    const x = px(r.x1), y = py(r.x2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = r.want ? RUST : TEAL;
    ctx.fillStyle = r.want ? RUST : PAPER;
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = r.want ? PAPER : TEAL;
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(r.want), x, y + 4.5);
    ctx.fillStyle = r.ok ? '#1d6b3a' : RUST;
    ctx.font = '700 15px system-ui, sans-serif';
    const ox = r.x1 === 1 ? -22 : 22;
    ctx.fillText(r.ok ? '✓' : '✗', x + ox, y + 5);
  });

  // Axes.
  ctx.fillStyle = MUTED;
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  [0, 1].forEach((v) => ctx.fillText(String(v), px(v), PY + S + 15));
  ctx.fillText('first input x1', PX + S / 2, PY + S + 33);
  ctx.textAlign = 'right';
  [0, 1].forEach((v) => ctx.fillText(String(v), PX - 6, py(v) + 4));
  ctx.save();
  ctx.translate(14, PY + S / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillText('second input x2', 0, 0);
  ctx.restore();
}

function drawNeuron() {
  const [w1t, w2t, bt] = state.t;
  const cx = 600, cy = 205, r = 42;
  ctx.fillStyle = INK;
  ctx.font = '600 14px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('One artificial neuron', 420, 30);

  const inputs = [['x1', 450, 140, w1t, 'w1'], ['x2', 450, 260, w2t, 'w2']];
  inputs.forEach(([name, x, y, wt, wname]) => {
    const neg = wt < 0;
    const ex = cx - r * Math.cos(Math.atan2(cy - y, cx - x)), ey = cy - r * Math.sin(Math.atan2(cy - y, cx - x));
    arrow(x + 22, y, ex, ey, neg ? TEAL : RUST, 1 + Math.abs(wt) / 10, neg ? [6, 4] : []);
    ctx.fillStyle = neg ? TEAL : RUST;
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${wname} = ${fmt(wt)}`, x + 10, y + (y < cy ? -32 : 44));
    ctx.fillStyle = PAPER;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillText(name, x, y + 4.5);
  });

  // Bias: a constant input of 1 with its own weight.
  const bneg = bt < 0;
  arrow(cx, 112, cx, cy - r, bneg ? TEAL : RUST, 1 + Math.abs(bt) / 10, bneg ? [6, 4] : []);
  ctx.fillStyle = bneg ? TEAL : RUST;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`bias b = ${fmt(bt)}`, cx + 12, 142);
  ctx.fillStyle = PAPER;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, 98, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.fillText('1', cx, 102.5);

  // The neuron body: sum, then activation.
  ctx.fillStyle = PAPER;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx, cy + r);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = '20px Georgia, serif';
  ctx.fillText('Σ', cx - 20, cy + 7);
  ctx.fillText('φ', cx + 20, cy + 7);
  arrow(cx + r, cy, 686, cy, INK, 2);
  ctx.font = '600 14px Georgia, serif';
  ctx.fillText('y', 701, cy + 5);

  ctx.fillStyle = MUTED;
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('z = w1·x1 + w2·x2 + b, then y = φ(z)', 420, 330);
  ctx.fillText(state.act === 'step' ? 'φ = step: y is 1 if z > 0, else 0' : 'φ = sigmoid: y = 1 / (1 + e^−z)', 420, 348);
  ctx.fillText('Solid rust arrow: positive weight.', 420, 366);
  ctx.fillText('Dashed teal: negative. Background: rust = y near 1.', 420, 384);
}

function draw(res) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  drawPlot(res);
  drawNeuron();
}

// ---------------------------------------------------------------- controls (the readable results live here)

function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  kids.forEach((k) => node.append(k));
  return node;
}

const gateSelect = el('select');
Object.entries(GATES).forEach(([key, g]) => gateSelect.append(el('option', { value: key, textContent: g.label })));
gateSelect.value = state.gate;
const actSelect = el('select');
[['step', 'Step'], ['sigmoid', 'Sigmoid']].forEach(([key, label]) => actSelect.append(el('option', { value: key, textContent: label })));
actSelect.value = state.act;

const sliders = [
  ['Weight w1', -40, 40],
  ['Weight w2', -40, 40],
  ['Bias b', -60, 60],
].map(([name, min, max], i) => {
  const input = el('input', { type: 'range', min: String(min), max: String(max), step: '1', value: String(state.t[i]) });
  input.setAttribute('aria-label', `${name}, from ${fmt(min)} to ${fmt(max)}`);
  const out = el('output', { value: fmt(state.t[i]) });
  input.addEventListener('input', () => {
    state.t[i] = Math.round(Number(input.value));
    refresh();
  });
  return { input, out, label: el('label', {}, `${name} `, input, out) };
});

const solveButton = el('button', { type: 'button', textContent: 'Show a solution' });
const resetButton = el('button', { type: 'button', textContent: 'Reset' });

const status = el('p', { className: 'neuron-status' });
status.style.cssText = 'flex:1 0 100%;margin:0;font-weight:600';
const note = el('p', {});
note.style.cssText = 'flex:1 0 100%;margin:0;color:#6b655a;font-size:12px';
note.textContent = 'The neuron says 1 when z > 0 (with a sigmoid, when y is above 0.5). Weights move in steps of 0.1, and every number here is computed from the same weights the drawing uses.';

// A visually hidden live region, updated only after the sliders stop moving.
const live = el('p', {});
live.setAttribute('role', 'status');
live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';

const table = el('table', {});
table.style.cssText = 'flex:1 0 100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums';
const caption = el('caption', { textContent: 'What the neuron does on each of the four input rows' });
caption.style.cssText = 'text-align:left;color:#6b655a;padding-bottom:.25rem';
const head = el('tr', {});
['x1', 'x2', 'Sum z', 'Output y', 'Neuron says', 'Target', 'Match'].forEach((h) => {
  const th = el('th', { textContent: h, scope: 'col' });
  th.style.cssText = 'text-align:right;padding:.2rem .5rem;border-bottom:1px solid #d9d1bf;font-weight:600';
  head.append(th);
});
const body = el('tbody', {});
const cells = ROWS.map(() => {
  const tr = el('tr', {});
  const tds = Array.from({ length: 7 }, () => {
    const td = el('td', {});
    td.style.cssText = 'text-align:right;padding:.2rem .5rem;border-bottom:1px solid #eee7d6';
    tr.append(td);
    return td;
  });
  body.append(tr);
  return tds;
});
table.append(caption, el('thead', {}, head), body);

let liveTimer = 0;
function refresh() {
  const res = evaluate();
  const g = GATES[state.gate];
  sliders.forEach((s, i) => {
    s.input.value = String(state.t[i]);
    s.out.value = fmt(state.t[i]);
    s.input.setAttribute('aria-valuetext', fmt(state.t[i]));
  });
  res.rows.forEach((r, i) => {
    const c = cells[i];
    c[0].textContent = String(r.x1);
    c[1].textContent = String(r.x2);
    c[2].textContent = (r.zt / 10).toFixed(1);
    c[3].textContent = state.act === 'step' ? String(r.y) : r.y.toFixed(3);
    c[4].textContent = String(r.says);
    c[5].textContent = String(r.want);
    c[6].textContent = r.ok ? 'yes' : 'no';
    c[6].style.fontWeight = r.ok ? '400' : '700';
  });
  let msg;
  if (res.correct === 4) msg = `${g.label}: all 4 rows correct. This neuron computes ${g.label}.`;
  else if (state.gate === 'XOR') msg = `XOR: ${res.correct} of 4 rows correct. No weights can get all four: the best a single step or sigmoid neuron can do is 3.`;
  else msg = `${g.label}: ${res.correct} of 4 rows correct. Move the sliders until all four match.`;
  status.textContent = msg;
  clearTimeout(liveTimer);
  liveTimer = setTimeout(() => {
    live.textContent = msg;
  }, 500);
  draw(res);
}

gateSelect.addEventListener('change', () => {
  state.gate = gateSelect.value;
  refresh();
});
actSelect.addEventListener('change', () => {
  state.act = actSelect.value;
  refresh();
});
solveButton.addEventListener('click', () => {
  state.t = GATES[state.gate].solution.slice();
  refresh();
});
resetButton.addEventListener('click', () => {
  state.t = START.slice();
  refresh();
});

controls.append(
  el('label', {}, 'Target gate ', gateSelect),
  el('label', {}, 'Activation φ ', actSelect),
  ...sliders.map((s) => s.label),
  solveButton,
  resetButton,
  status,
  table,
  note,
  live,
);

// The page sizes this frame from its first height report, which can arrive while the frame is still 0 px wide.
// A minimum width keeps the controls from being measured stacked a few pixels wide, thousands of pixels tall.
controls.style.minWidth = '280px';

refresh();
