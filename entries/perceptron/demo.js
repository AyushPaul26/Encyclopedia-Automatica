// A perceptron learning a straight line between two classes, one example at a time.

const canvas = document.getElementById('demo');
const ctx = canvas.getContext('2d');
const controls = document.getElementById('controls');
const W = canvas.width;
const H = canvas.height;
const ORANGE = '#d9622b';
const TEAL = '#1c7a82';

// World is [-1.8, 1.8] x [-1, 1] so the aspect ratio matches the canvas.
const XR = 1.8;
const toPx = (x, y) => [((x + XR) / (2 * XR)) * W, ((1 - y) / 2) * H];
const toWorld = (px, py) => [(px / W) * 2 * XR - XR, 1 - (py / H) * 2];

const s = {
  points: [], // { x, y, label: +1 | -1 }
  w: [0, 0],
  b: 0,
  i: 0, // index of the next example
  epoch: 0,
  mistakesThisEpoch: 0,
  totalMistakes: 0,
  running: false,
  flash: null, // { point, correct }
  colour: 1,
  status: '',
};

function presetSeparable() {
  s.points = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let k = 0; k < 14; k++) s.points.push({ x: -0.7 + rnd() * 0.6, y: 0.3 + rnd() * 0.45, label: 1 });
  for (let k = 0; k < 14; k++) s.points.push({ x: 0.7 + rnd() * 0.6, y: -0.3 + rnd() * 0.45, label: -1 });
  reset();
}
function presetXor() {
  s.points = [
    { x: -0.6, y: -0.6, label: 1 },
    { x: 0.6, y: 0.6, label: 1 },
    { x: -0.6, y: 0.6, label: -1 },
    { x: 0.6, y: -0.6, label: -1 },
  ];
  reset();
}
function reset() {
  s.w = [0.2, -0.6];
  s.b = 0.1;
  s.i = 0;
  s.epoch = 0;
  s.mistakesThisEpoch = 0;
  s.totalMistakes = 0;
  s.running = false;
  s.flash = null;
  s.status = '';
}

const predict = (p) => (s.w[0] * p.x + s.w[1] * p.y + s.b > 0 ? 1 : -1);

function learnOne() {
  if (!s.points.length) return;
  const p = s.points[s.i];
  const correct = predict(p) === p.label;
  if (!correct) {
    s.w[0] += 0.5 * p.label * p.x;
    s.w[1] += 0.5 * p.label * p.y;
    s.b += 0.5 * p.label;
    s.mistakesThisEpoch++;
    s.totalMistakes++;
  }
  s.flash = { point: p, correct, t: performance.now() };
  s.i++;
  if (s.i >= s.points.length) {
    s.i = 0;
    s.epoch++;
    if (s.mistakesThisEpoch === 0) {
      s.running = false;
      s.status = `Converged: every point is on the right side after ${s.epoch} epochs.`;
    } else if (s.epoch >= 60) {
      s.running = false;
      s.status = 'Still making mistakes after 60 epochs. Can a straight line separate these points?';
    }
    s.mistakesThisEpoch = 0;
  }
}

function draw() {
  // Shade the two half-planes.
  const img = ctx.createImageData(W, H);
  for (let py = 0; py < H; py += 1) {
    for (let px = 0; px < W; px += 1) {
      const [x, y] = toWorld(px, py);
      const v = s.w[0] * x + s.w[1] * y + s.b;
      const i = (py * W + px) * 4;
      if (v > 0) { img.data[i] = 252; img.data[i + 1] = 232; img.data[i + 2] = 218; }
      else { img.data[i] = 221; img.data[i + 1] = 240; img.data[i + 2] = 240; }
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Decision boundary: w0 x + w1 y + b = 0
  if (Math.abs(s.w[0]) + Math.abs(s.w[1]) > 1e-9) {
    ctx.strokeStyle = '#1d1b17';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    if (Math.abs(s.w[1]) > Math.abs(s.w[0])) {
      const y = (x) => -(s.w[0] * x + s.b) / s.w[1];
      ctx.moveTo(...toPx(-XR, y(-XR)));
      ctx.lineTo(...toPx(XR, y(XR)));
    } else {
      const x = (y) => -(s.w[1] * y + s.b) / s.w[0];
      ctx.moveTo(...toPx(x(-1), -1));
      ctx.lineTo(...toPx(x(1), 1));
    }
    ctx.stroke();
  }

  for (const p of s.points) {
    const [px, py] = toPx(p.x, p.y);
    ctx.beginPath();
    ctx.arc(px, py, 7, 0, Math.PI * 2);
    ctx.fillStyle = p.label === 1 ? ORANGE : TEAL;
    ctx.fill();
    ctx.lineWidth = predict(p) === p.label ? 1.5 : 3;
    ctx.strokeStyle = predict(p) === p.label ? '#fff' : '#1d1b17';
    ctx.stroke();
  }

  if (s.flash && performance.now() - s.flash.t < 400) {
    const [px, py] = toPx(s.flash.point.x, s.flash.point.y);
    ctx.beginPath();
    ctx.arc(px, py, 15, 0, Math.PI * 2);
    ctx.strokeStyle = s.flash.correct ? '#2e8b57' : '#c0392b';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  if (!s.points.length) {
    ctx.fillStyle = 'rgba(29,27,23,.75)';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Click to add points', W / 2, H / 2);
  }

  out.epoch.value = String(s.epoch);
  out.mistakes.value = String(s.totalMistakes);
  out.weights.value = `w = (${s.w[0].toFixed(2)}, ${s.w[1].toFixed(2)}), b = ${s.b.toFixed(2)}`;
  out.status.value = s.status;
  trainBtn.textContent = s.running ? 'Pause' : 'Train';
  colourBtn.textContent = s.colour === 1 ? 'Adding: orange' : 'Adding: teal';
}

canvas.addEventListener('pointerdown', (e) => {
  const r = canvas.getBoundingClientRect();
  const [x, y] = toWorld(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H);
  const label = e.shiftKey ? -s.colour : s.colour;
  s.points.push({ x, y, label });
  s.status = '';
});

function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  Object.assign(n, props);
  kids.forEach((k) => n.append(k));
  return n;
}
const button = (label, fn) => {
  const b = el('button', { type: 'button', textContent: label });
  b.addEventListener('click', fn);
  return b;
};
const trainBtn = button('Train', () => {
  s.running = !s.running;
  if (s.running) s.status = '';
});
const colourBtn = button('Adding: orange', () => (s.colour = -s.colour));
const out = { epoch: el('output'), mistakes: el('output'), weights: el('output'), status: el('output') };
controls.append(
  trainBtn,
  button('Step', () => { s.running = false; learnOne(); }),
  button('Reset line', reset),
  colourBtn,
  button('Clear', () => { s.points = []; reset(); }),
  button('XOR', presetXor),
  button('Clusters', presetSeparable),
  el('span', {}, 'Epoch ', out.epoch),
  el('span', {}, 'Mistakes ', out.mistakes),
  out.weights,
  out.status,
);

presetSeparable();
let last = 0;
function frame(t) {
  if (s.running && t - last > 120) {
    learnOne();
    last = t;
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
