// A 2D toy of the first AlphaFold's idea: fold a chain by gradient descent on predicted distances.
//
// A hidden target shape (a 20-bead chain, neighbouring beads 1 apart) has a distance between
// every pair of beads. A "network" predicts each distance with some error. The search starts
// from a random chain, then follows the gradient of the potential
//     V = sum over bonded pairs 20 (d - 1)^2  +  sum over other pairs (d - predicted distance)^2
// downhill for 800 steps, and repeats from new random starts. The lowest V found so far is kept,
// as the first AlphaFold kept the lowest-scoring of its 5,000 runs per protein.
// Simplifications: 2D not 3D; squared error (a Gaussian) instead of the network's learned
// distance distributions; plain gradient descent instead of L-BFGS; 40 runs instead of 5,000.
// RMSD is the root-mean-square distance between bead positions after the best shift, rotation
// and possible mirror flip: distances alone cannot tell a shape from its mirror image.

const canvas = document.getElementById('demo');
const ctx = canvas.getContext('2d');
const controls = document.getElementById('controls');
const W = canvas.width;
const H = canvas.height;

// The page lays this frame out before it has given the frame a size. While the frame is 0 pixels
// wide the controls would pile up into a column thousands of pixels tall, so they stay out of
// the layout until there is room.
document.documentElement.style.overflow = 'hidden';
let waiting = !innerWidth;
if (waiting) controls.style.display = 'none';

const INK = '#1d1b17', MUTED = '#6b655a', RULE = '#d9d1bf', PAPER = '#fffdf8';
const RUST = '#b4441f', TEAL = '#1c7a82';
const FONT = 'system-ui, sans-serif';

const N = 20, BOND_K = 20, STEPS = 800, STEPS_PER_FRAME = 20, LR = 0.004, MAX_RUNS = 40;
const TARGET = []; // a snake: 4 beads across, 5 rows, each row reversing the last
for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) TARGET.push([r % 2 === 0 ? c : 3 - c, r]);

let seed = 20;
function rng() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function gauss() {
  let u = 0;
  while (u === 0) u = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

// The true distances, and one fixed draw of standard-normal errors, scaled by the slider.
const trueD = [], noise = [];
for (let i = 0; i < N; i++) {
  trueD.push([]);
  noise.push([]);
  for (let j = 0; j < N; j++) {
    trueD[i].push(Math.hypot(TARGET[i][0] - TARGET[j][0], TARGET[i][1] - TARGET[j][1]));
    noise[i].push(0);
  }
}
for (let i = 0; i < N; i++) for (let j = i + 2; j < N; j++) noise[i][j] = noise[j][i] = gauss();

const st = { err: 0.3, mu: [], x: new Float64Array(2 * N), step: 0, runs: [], best: -1, bestPts: null, curPts: null, running: true, dirty: true };
const grad = new Float64Array(2 * N);

function setPredictions() {
  st.mu = [];
  for (let i = 0; i < N; i++) {
    st.mu.push([]);
    for (let j = 0; j < N; j++) st.mu[i].push(Math.max(0.5, trueD[i][j] + st.err * noise[i][j]));
  }
}

// The potential V, and its gradient written into `grad`.
function potential(x) {
  let V = 0;
  grad.fill(0);
  for (let i = 0; i < N; i++) {
    for (let j = i + 1; j < N; j++) {
      const dx = x[2 * i] - x[2 * j], dy = x[2 * i + 1] - x[2 * j + 1];
      const d = Math.hypot(dx, dy) || 1e-9;
      const bonded = j === i + 1;
      const k = bonded ? BOND_K : 1;
      const diff = d - (bonded ? 1 : st.mu[i][j]);
      V += k * diff * diff;
      const f = (2 * k * diff) / d;
      grad[2 * i] += f * dx; grad[2 * i + 1] += f * dy;
      grad[2 * j] -= f * dx; grad[2 * j + 1] -= f * dy;
    }
  }
  return V;
}

// Best match of a shape to the target over shifts, rotations and mirror flips.
// Returns the RMSD and the shape moved into the target's frame.
function align(x) {
  let ax = 0, ay = 0;
  for (let i = 0; i < N; i++) { ax += TARGET[i][0]; ay += TARGET[i][1]; }
  ax /= N; ay /= N;
  let best = null;
  for (const flip of [1, -1]) {
    let bx = 0, by = 0;
    for (let i = 0; i < N; i++) { bx += x[2 * i]; by += flip * x[2 * i + 1]; }
    bx /= N; by /= N;
    let A = 0, B = 0, sa = 0, sb = 0;
    for (let i = 0; i < N; i++) {
      const pax = TARGET[i][0] - ax, pay = TARGET[i][1] - ay;
      const pbx = x[2 * i] - bx, pby = flip * x[2 * i + 1] - by;
      A += pax * pbx + pay * pby;
      B += pax * pby - pay * pbx;
      sa += pax * pax + pay * pay;
      sb += pbx * pbx + pby * pby;
    }
    const rmsd = Math.sqrt(Math.max(0, sa + sb - 2 * Math.hypot(A, B)) / N);
    if (!best || rmsd < best.rmsd) {
      const th = Math.atan2(-B, A), c = Math.cos(th), s = Math.sin(th);
      const pts = [];
      for (let i = 0; i < N; i++) {
        const qx = x[2 * i] - bx, qy = flip * x[2 * i + 1] - by;
        pts.push([ax + qx * c - qy * s, ay + qx * s + qy * c]);
      }
      best = { rmsd, pts };
    }
  }
  return best;
}

function startRun() {
  let a = rng() * 2 * Math.PI, px = 0, py = 0;
  for (let i = 0; i < N; i++) {
    st.x[2 * i] = px; st.x[2 * i + 1] = py;
    a += (rng() - 0.5) * 2.4;
    px += Math.cos(a); py += Math.sin(a);
  }
  st.step = 0;
  st.curPts = align(st.x).pts;
}

function restart() {
  setPredictions();
  st.runs = [];
  st.best = -1;
  st.bestPts = null;
  st.running = true;
  startRun();
  updateResults();
  st.dirty = true;
}

function advance() {
  for (let s = 0; s < STEPS_PER_FRAME; s++) {
    potential(st.x);
    for (let k = 0; k < 2 * N; k++) st.x[k] -= LR * grad[k];
  }
  st.step += STEPS_PER_FRAME;
  st.curPts = align(st.x).pts;
  if (st.step >= STEPS) {
    const V = potential(st.x), a = align(st.x);
    st.runs.push({ V, rmsd: a.rmsd });
    if (st.best < 0 || V < st.runs[st.best].V) { st.best = st.runs.length - 1; st.bestPts = a.pts; }
    if (st.runs.length >= MAX_RUNS) st.running = false;
    else startRun();
    updateResults();
  }
}

// ---------- Drawing ----------
function text(str, x, y, font, colour, align) {
  ctx.font = font;
  ctx.fillStyle = colour;
  ctx.textAlign = align || 'left';
  ctx.fillText(str, x, y);
}

const UNIT_WIDE = 36; // pixels per bond length

// On a phone the 720-pixel drawing is scaled down to the frame, so small text would become unreadable.
// A narrow frame therefore gets a simpler drawing with large titles, and the numbers are in the text below.
function isNarrow() {
  return canvas.clientWidth > 0 && canvas.clientWidth < 520;
}

function layout() {
  if (isNarrow()) {
    return { narrow: true, unit: 56, titleFont: '600 26px ' + FONT, titleY: 34,
      panels: [{ x: 5, y: 50, w: 226, h: 330 }, { x: 243, y: 50, w: 226, h: 330 }, { x: 481, y: 50, w: 226, h: 330 }] };
  }
  return { narrow: false, unit: UNIT_WIDE, titleFont: '600 16px ' + FONT, titleY: 20,
    panels: [{ x: 10, y: 30, w: 220, h: 176 }, { x: 250, y: 30, w: 220, h: 176 }, { x: 490, y: 30, w: 220, h: 176 }] };
}

function chain(p, unit, pts, colour, width, dash, beads) {
  const ox = p.x + p.w / 2 - 1.5 * unit, oy = p.y + p.h / 2 - 2 * unit;
  const k = unit / UNIT_WIDE;
  ctx.save();
  ctx.beginPath();
  ctx.rect(p.x, p.y, p.w, p.h);
  ctx.clip();
  ctx.strokeStyle = colour;
  ctx.lineWidth = width * k;
  ctx.setLineDash(dash.map((d) => d * k));
  ctx.beginPath();
  pts.forEach((q, i) => (i ? ctx.lineTo(ox + q[0] * unit, oy + q[1] * unit) : ctx.moveTo(ox + q[0] * unit, oy + q[1] * unit)));
  ctx.stroke();
  ctx.setLineDash([]);
  if (beads) {
    ctx.fillStyle = colour;
    pts.forEach((q, i) => {
      const x = ox + q[0] * unit, y = oy + q[1] * unit;
      ctx.beginPath();
      if (i === 0) ctx.rect(x - 6 * k, y - 6 * k, 12 * k, 12 * k); // the first bead is a square, so a mirror image is visible
      else ctx.arc(x, y, 4.5 * k, 0, 2 * Math.PI);
      ctx.fill();
    });
  }
  ctx.restore();
}

function draw() {
  const L = layout();
  const P = L.panels;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  P.forEach((p) => {
    ctx.strokeStyle = RULE;
    ctx.lineWidth = 1;
    ctx.strokeRect(p.x, p.y, p.w, p.h);
  });
  ['Target (hidden)', 'Latest run', 'Lowest V so far'].forEach((t, i) => text(t, P[i].x, L.titleY, L.titleFont, INK));

  chain(P[0], L.unit, TARGET, INK, 2.5, [], true);
  if (st.curPts) {
    chain(P[1], L.unit, TARGET, RULE, 2, [5, 4], false);
    chain(P[1], L.unit, st.curPts, RUST, 2.5, [], true);
  }
  if (st.bestPts) {
    chain(P[2], L.unit, TARGET, RULE, 2, [5, 4], false);
    chain(P[2], L.unit, st.bestPts, TEAL, 2.5, [], true);
  }

  if (!L.narrow) {
    text('20 beads; square = first bead', P[0].x, 228, '14px ' + FONT, MUTED);
    if (st.best >= 0) {
      const b = st.runs[st.best];
      text(`V = ${b.V.toFixed(1)}, RMSD = ${b.rmsd.toFixed(2)}`, P[2].x, 228, '14px ' + FONT, TEAL);
    }

    // Scatter: the final V of each finished run against how far its shape is from the target.
    const S = { x: 66, y: 258, w: 620, h: 86 };
    const vmax = Math.max(1, ...st.runs.map((r) => r.V)) * 1.05, RMAX = 1.5;
    ctx.strokeStyle = RULE;
    ctx.lineWidth = 1;
    ctx.strokeRect(S.x, S.y, S.w, S.h);
    text('circle: a finished run, diamond: lowest V', S.x + S.w, 248, '14px ' + FONT, MUTED, 'right');
    text('1.5', S.x - 6, S.y + 12, '14px ' + FONT, MUTED, 'right');
    text('0', S.x - 6, S.y + S.h, '14px ' + FONT, MUTED, 'right');
    text('0', S.x, S.y + S.h + 17, '14px ' + FONT, MUTED, 'center');
    text(vmax.toFixed(0), S.x + S.w, S.y + S.h + 17, '14px ' + FONT, MUTED, 'right');
    text('final V of each run', S.x + S.w / 2, S.y + S.h + 38, '14px ' + FONT, INK, 'center');
    ctx.save();
    ctx.translate(14, S.y + S.h / 2 + 6);
    ctx.rotate(-Math.PI / 2);
    text('RMSD', 0, 0, '14px ' + FONT, INK, 'center');
    ctx.restore();
    st.runs.forEach((r, i) => {
      const x = S.x + (r.V / vmax) * S.w, y = S.y + S.h - (Math.min(r.rmsd, RMAX) / RMAX) * S.h;
      ctx.beginPath();
      if (i === st.best) {
        ctx.fillStyle = TEAL;
        ctx.moveTo(x, y - 7); ctx.lineTo(x + 7, y); ctx.lineTo(x, y + 7); ctx.lineTo(x - 7, y); ctx.closePath();
        ctx.fill();
      } else {
        ctx.arc(x, y, 4, 0, 2 * Math.PI);
        ctx.strokeStyle = MUTED;
        ctx.stroke();
      }
    });
  }
  st.dirty = false;
}

// ---------- Results as text (screen readers, and readable on phones) ----------
// Rebuilt when a run finishes or the search restarts, never on every animation frame.
const results = document.createElement('div');
results.setAttribute('role', 'group');
results.setAttribute('aria-label', 'Search results');
results.style.cssText = 'flex-basis:100%;font-size:15px;line-height:1.45';
canvas.setAttribute('role', 'img');
canvas.setAttribute('aria-label', 'Three drawings of a 20-bead chain: the hidden target, the latest search run and the run with the lowest potential V so far, and a chart of each finished run. The same numbers are in the text below.');

function updateResults() {
  const done = st.runs.length;
  const lines = [];
  lines.push(`Prediction error ${st.err.toFixed(2)} bond lengths per predicted distance. ${done} of ${MAX_RUNS} runs finished${st.running ? '' : ', so the search is complete'}.`);
  if (st.best >= 0) {
    const b = st.runs[st.best];
    lines.push(`Lowest potential V so far: ${b.V.toFixed(1)}, with an RMSD of ${b.rmsd.toFixed(2)} from the target (in bond lengths, mirror image allowed).`);
    const limit = b.V * 1.05 + 0.5;
    const other = st.runs.filter((r) => r.V > limit);
    const range = (vals, nd) => {
      const lo = Math.min(...vals).toFixed(nd), hi = Math.max(...vals).toFixed(nd);
      return lo === hi ? lo : `${lo} to ${hi}`;
    };
    let line = `${done - other.length} of ${done} finished runs ended within 5 percent (plus 0.5) of that V.`;
    if (other.length) line += ` ${other.length} ended higher, stuck in a poorer fold: V ${range(other.map((r) => r.V), 1)}, RMSD ${range(other.map((r) => r.rmsd), 2)}.`;
    lines.push(line);
  } else {
    lines.push('The first run is still descending.');
  }
  lines.push('Toy model: a 20-bead chain in 2D, squared error instead of learned distance distributions. The square marks the first bead.');
  results.replaceChildren(...lines.map((l) => { const p = document.createElement('p'); p.style.margin = '0.15rem 0'; p.textContent = l; return p; }));
}

// ---------- Controls ----------
function el(tag, props, ...kids) {
  const e = Object.assign(document.createElement(tag), props || {});
  kids.forEach((k) => e.append(k));
  return e;
}
const errIn = el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(st.err) });
errIn.setAttribute('aria-label', 'Prediction error in bond lengths');
const errOut = el('output', {}, st.err.toFixed(2));
const restartBtn = el('button', { type: 'button' }, 'Restart search');
const pauseBtn = el('button', { type: 'button' }, 'Pause');
let paused = false;

errIn.addEventListener('input', () => {
  st.err = Number(errIn.value);
  errOut.value = st.err.toFixed(2);
  restart();
});
restartBtn.addEventListener('click', restart);
pauseBtn.addEventListener('click', () => {
  paused = !paused;
  pauseBtn.textContent = paused ? 'Resume' : 'Pause';
});
controls.append(el('label', {}, 'Prediction error ', errIn, ' ', errOut), restartBtn, pauseBtn, results);

addEventListener('resize', () => { st.dirty = true; });

// ---------- Loop ----------
function tick() {
  if (waiting && innerWidth) {
    waiting = false;
    controls.style.display = '';
    st.dirty = true;
  }
  if (st.running && !paused) {
    advance();
    st.dirty = true;
  }
  if (st.dirty) draw();
  requestAnimationFrame(tick);
}
restart();
requestAnimationFrame(tick);
