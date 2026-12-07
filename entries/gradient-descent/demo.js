// Gradient descent on a 2D loss surface.
// Click to drop a starting point; the ball follows the negative gradient.

const canvas = document.getElementById('demo');
const ctx = canvas.getContext('2d');
const controls = document.getElementById('controls');
const W = canvas.width;
const H = canvas.height;

// World coordinates shown on the canvas.
const X0 = -4.5, X1 = 4.5, Y0 = -2.5, Y1 = 2.5;
const toPx = (x, y) => [((x - X0) / (X1 - X0)) * W, ((Y1 - y) / (Y1 - Y0)) * H];
const toWorld = (px, py) => [X0 + (px / W) * (X1 - X0), Y1 - (py / H) * (Y1 - Y0)];

const state = { lr: 0.05, momentum: false, ripples: false, path: [], v: [0, 0], steps: 0, status: '' };

// A tilted, elongated bowl: steep across, shallow along. Optional ripples add local minima.
const TH = 0.45, C = Math.cos(TH), S = Math.sin(TH);
function loss(x, y) {
  const u = x * C + y * S;
  const v = -x * S + y * C;
  let f = 0.1 * u * u + 1.6 * v * v;
  if (state.ripples) f += 0.35 * (1 - Math.cos(2.2 * x)) * (1 - Math.cos(2.2 * y)) * 0.5;
  return f;
}
function grad(x, y) {
  const h = 1e-4;
  return [(loss(x + h, y) - loss(x - h, y)) / (2 * h), (loss(x, y + h) - loss(x, y - h)) / (2 * h)];
}

// Precomputed background: filled contour bands.
let background = null;
function paintBackground() {
  const img = ctx.createImageData(W, H);
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const [x, y] = toWorld(px, py);
      const f = loss(x, y);
      const t = Math.min(1, Math.log1p(f) / Math.log1p(14));
      const band = Math.floor(t * 14) / 14;
      const edge = Math.abs(t * 14 - Math.round(t * 14)) < 0.06 ? 0.86 : 1;
      // teal (low) -> cream (high)
      const r = (28 + band * 222) * edge;
      const g = (110 + band * 133) * edge;
      const b = (120 + band * 110) * edge;
      const i = (py * W + px) * 4;
      img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
    }
  }
  background = img;
}

function draw() {
  ctx.putImageData(background, 0, 0);
  const p = state.path;
  if (p.length) {
    ctx.strokeStyle = '#b4441f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    p.forEach(([x, y], i) => {
      const [px, py] = toPx(x, y);
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    });
    ctx.stroke();
    ctx.fillStyle = '#b4441f';
    for (const [x, y] of p) {
      const [px, py] = toPx(x, y);
      ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
    }
    const [x, y] = p[p.length - 1];
    const [px, py] = toPx(x, y);
    ctx.beginPath();
    ctx.arc(px, py, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(29,27,23,.75)';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Click anywhere to drop the ball', W / 2, H / 2);
  }
  // Mark the minimum.
  const [mx, my] = toPx(0, 0);
  ctx.strokeStyle = 'rgba(255,255,255,.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(mx - 6, my - 6); ctx.lineTo(mx + 6, my + 6);
  ctx.moveTo(mx + 6, my - 6); ctx.lineTo(mx - 6, my + 6);
  ctx.stroke();

  const last = p[p.length - 1];
  out.steps.value = String(state.steps);
  out.loss.value = last ? loss(last[0], last[1]).toFixed(4) : '–';
  out.status.value = state.status;
}

function step() {
  const p = state.path;
  if (!p.length || state.status) return;
  const [x, y] = p[p.length - 1];
  const [gx, gy] = grad(x, y);
  let dx, dy;
  if (state.momentum) {
    state.v = [0.9 * state.v[0] - state.lr * gx, 0.9 * state.v[1] - state.lr * gy];
    [dx, dy] = state.v;
  } else {
    dx = -state.lr * gx;
    dy = -state.lr * gy;
  }
  const nx = x + dx, ny = y + dy;
  state.steps++;
  if (!isFinite(nx) || Math.abs(nx) > 40 || Math.abs(ny) > 40) {
    state.status = 'Diverged: the learning rate is too large.';
    return;
  }
  p.push([nx, ny]);
  if (Math.hypot(dx, dy) < 1e-4 && Math.hypot(gx, gy) < 1e-3) {
    state.status = loss(nx, ny) < 0.01 ? 'Converged to the minimum.' : 'Stuck in a local minimum.';
  } else if (state.steps >= 600) {
    state.status = 'Stopped after 600 steps.';
  }
}

function start(x, y) {
  state.path = [[x, y]];
  state.v = [0, 0];
  state.steps = 0;
  state.status = '';
}

canvas.addEventListener('pointerdown', (e) => {
  const r = canvas.getBoundingClientRect();
  const [x, y] = toWorld(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H);
  start(x, y);
});

// Controls
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  Object.assign(n, props);
  kids.forEach((k) => n.append(k));
  return n;
}
const lr = el('input', { type: 'range', min: '-2.3', max: '-0.15', step: '0.01', value: String(Math.log10(0.05)) });
const lrOut = el('output', { value: '0.050' });
lr.addEventListener('input', () => {
  state.lr = 10 ** Number(lr.value);
  lrOut.value = state.lr.toFixed(3);
  if (state.path.length) start(...state.path[0]);
});
const mom = el('input', { type: 'checkbox' });
mom.addEventListener('change', () => {
  state.momentum = mom.checked;
  if (state.path.length) start(...state.path[0]);
});
const rip = el('input', { type: 'checkbox' });
rip.addEventListener('change', () => {
  state.ripples = rip.checked;
  paintBackground();
  if (state.path.length) start(...state.path[0]);
});
const again = el('button', { type: 'button', textContent: 'Replay' });
again.addEventListener('click', () => state.path.length && start(...state.path[0]));
const out = { steps: el('output'), loss: el('output'), status: el('output') };

controls.append(
  el('label', {}, 'Learning rate ', lr, lrOut),
  el('label', {}, mom, ' Momentum'),
  el('label', {}, rip, ' Ripples'),
  again,
  el('span', {}, 'Steps ', out.steps),
  el('span', {}, 'Loss ', out.loss),
  out.status,
);

paintBackground();
start(-3.8, 1.6);
let last = 0;
function frame(t) {
  if (t - last > 30) {
    step();
    last = t;
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
