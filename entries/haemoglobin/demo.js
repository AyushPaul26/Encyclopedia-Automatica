// @title Cooperative oxygen binding and the Bohr effect
// @description Explore how oxygen pressure and blood pH control haemoglobin saturation and unloading.

const canvas = document.getElementById('demo');
const ctx = canvas.getContext('2d');
const controls = document.getElementById('controls');
const W = canvas.width;
const H = canvas.height;

// Plot area (left) and tetramer schematic area (right).
const PLOT = { x0: 60, y0: 38, w: 390, h: 300 };
const TETRA = { cx: 585, cy: 175 };

const state = {
  po2: 40,
  ph: 7.4,
  showMyoglobin: true,
  dragging: false,
};

// Bohr shift: log10(P50) changes by ~ -0.48 * (pH - 7.4), with P50 = 26.8 mmHg at pH 7.4.
function getP50(ph) {
  return 26.8 * Math.pow(10, -0.48 * (ph - 7.4));
}

// Hill equation for haemoglobin (n = 2.8).
function hbSaturation(po2, ph) {
  if (po2 <= 0) return 0;
  const n = 2.8;
  const p50 = getP50(ph);
  const pn = Math.pow(po2, n);
  return pn / (pn + Math.pow(p50, n));
}

// Hyperbolic binding for single-site myoglobin (n = 1, P50 = 2.8 mmHg).
function mbSaturation(po2) {
  if (po2 <= 0) return 0;
  return po2 / (po2 + 2.8);
}

function toPx(po2, sat) {
  const x = PLOT.x0 + (po2 / 100) * PLOT.w;
  const y = PLOT.y0 + (1 - sat) * PLOT.h;
  return [x, y];
}

function drawPlot() {
  // Background card
  ctx.fillStyle = '#fbf8f3';
  ctx.fillRect(0, 0, W, H);

  // Physiological zones: tissue (~20-40 mmHg) and lungs (~90-100 mmHg)
  const [tx0] = toPx(20, 0);
  const [tx1] = toPx(40, 0);
  ctx.fillStyle = 'rgba(180, 68, 31, 0.08)';
  ctx.fillRect(tx0, PLOT.y0, tx1 - tx0, PLOT.h);

  const [lx0] = toPx(90, 0);
  const [lx1] = toPx(100, 0);
  ctx.fillStyle = 'rgba(28, 122, 130, 0.09)';
  ctx.fillRect(lx0, PLOT.y0, lx1 - lx0, PLOT.h);

  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8f3a1e';
  ctx.fillText('Tissues', (tx0 + tx1) / 2, PLOT.y0 + 14);
  ctx.fillStyle = '#1c7a82';
  ctx.fillText('Lungs', (lx0 + lx1) / 2, PLOT.y0 + 14);

  // Grid lines and axes
  ctx.strokeStyle = '#e5ded2';
  ctx.lineWidth = 1;
  for (let p = 0; p <= 100; p += 20) {
    const [gx] = toPx(p, 0);
    ctx.beginPath();
    ctx.moveTo(gx, PLOT.y0);
    ctx.lineTo(gx, PLOT.y0 + PLOT.h);
    ctx.stroke();
    ctx.fillStyle = '#5a534a';
    ctx.textAlign = 'center';
    ctx.fillText(String(p), gx, PLOT.y0 + PLOT.h + 16);
  }
  for (let s = 0; s <= 100; s += 25) {
    const [, gy] = toPx(0, s / 100);
    ctx.beginPath();
    ctx.moveTo(PLOT.x0, gy);
    ctx.lineTo(PLOT.x0 + PLOT.w, gy);
    ctx.stroke();
    ctx.fillStyle = '#5a534a';
    ctx.textAlign = 'right';
    ctx.fillText(`${s}%`, PLOT.x0 - 8, gy + 4);
  }

  // Axis frame
  ctx.strokeStyle = '#8c8275';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PLOT.x0, PLOT.y0);
  ctx.lineTo(PLOT.x0, PLOT.y0 + PLOT.h);
  ctx.lineTo(PLOT.x0 + PLOT.w, PLOT.y0 + PLOT.h);
  ctx.stroke();

  // Axis titles
  ctx.fillStyle = '#2d2822';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Oxygen partial pressure pO₂ (mmHg)', PLOT.x0 + PLOT.w / 2, PLOT.y0 + PLOT.h + 36);

  ctx.save();
  ctx.translate(18, PLOT.y0 + PLOT.h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('O₂ Saturation (%)', 0, 0);
  ctx.restore();

  // Optional Myoglobin reference curve
  if (state.showMyoglobin) {
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = '#7a7267';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let p = 0; p <= 100; p += 1) {
      const [px, py] = toPx(p, mbSaturation(p));
      p === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    const [mx, my] = toPx(58, mbSaturation(58));
    ctx.fillStyle = '#625b52';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Myoglobin (no cooperativity)', mx - 18, my - 10);
  }

  // Faint pH 7.4 reference curve if pH != 7.4
  if (Math.abs(state.ph - 7.4) > 0.01) {
    ctx.strokeStyle = 'rgba(180, 68, 31, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let p = 0; p <= 100; p += 1) {
      const [px, py] = toPx(p, hbSaturation(p, 7.4));
      p === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Active Haemoglobin curve
  ctx.strokeStyle = '#b4441f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let p = 0; p <= 100; p += 1) {
    const [px, py] = toPx(p, hbSaturation(p, state.ph));
    p === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.stroke();

  // P50 marker
  const p50 = getP50(state.ph);
  if (p50 <= 100) {
    const [p50x, p50y] = toPx(p50, 0.5);
    ctx.strokeStyle = 'rgba(28, 122, 130, 0.55)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(p50x, PLOT.y0 + PLOT.h);
    ctx.lineTo(p50x, p50y);
    ctx.lineTo(PLOT.x0, p50y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Current operating point
  const sat = hbSaturation(state.po2, state.ph);
  const [curX, curY] = toPx(state.po2, sat);
  ctx.beginPath();
  ctx.arc(curX, curY, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#b4441f';
  ctx.stroke();
}

function drawTetramer() {
  const sat = hbSaturation(state.po2, state.ph);
  const boundCount = Math.round(sat * 4);
  const isRelaxed = sat >= 0.5;

  // Title above schematic
  ctx.fillStyle = '#2d2822';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Haemoglobin Tetramer (HbA)', TETRA.cx, 46);

  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = isRelaxed ? '#1c7a82' : '#8f3a1e';
  ctx.fillText(
    isRelaxed ? 'Relaxed (R) state — high O₂ affinity' : 'Tense (T) state — low O₂ affinity',
    TETRA.cx,
    66
  );

  // T-state is tighter/more compact; R-state opens slightly
  const spread = isRelaxed ? 46 : 38;
  const subunits = [
    { dx: -spread, dy: -spread, label: 'α₁', color: '#d9c8b4' },
    { dx: spread, dy: -spread, label: 'β₁', color: '#c7d6d5' },
    { dx: -spread, dy: spread, label: 'β₂', color: '#c7d6d5' },
    { dx: spread, dy: spread, label: 'α₂', color: '#d9c8b4' },
  ];

  // Draw subunit connections
  ctx.strokeStyle = '#cfc5b7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(TETRA.cx - spread, TETRA.cy - spread);
  ctx.lineTo(TETRA.cx + spread, TETRA.cy - spread);
  ctx.lineTo(TETRA.cx + spread, TETRA.cy + spread);
  ctx.lineTo(TETRA.cx - spread, TETRA.cy + spread);
  ctx.closePath();
  ctx.stroke();

  subunits.forEach((sub, idx) => {
    const sx = TETRA.cx + sub.dx;
    const sy = TETRA.cy + sub.dy;
    const hasO2 = idx < boundCount;

    // Globin subunit circle
    ctx.beginPath();
    ctx.arc(sx, sy, 30, 0, Math.PI * 2);
    ctx.fillStyle = sub.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#6f665b';
    ctx.stroke();

    // Haem ring + Fe2+
    ctx.beginPath();
    ctx.arc(sx, sy, 11, 0, Math.PI * 2);
    ctx.fillStyle = hasO2 ? '#c93b2b' : '#6b2d26';
    ctx.fill();

    // Subunit label
    ctx.fillStyle = '#2d2822';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(sub.label, sx, sy - 16);

    // Bound O2 pair
    if (hasO2) {
      ctx.beginPath();
      ctx.arc(sx + 8, sy + 14, 5, 0, Math.PI * 2);
      ctx.arc(sx + 15, sy + 14, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#1c7a82';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  });

  // Readout box
  const p50 = getP50(state.ph);
  ctx.fillStyle = '#f2ece2';
  ctx.fillRect(480, 265, 210, 95);
  ctx.strokeStyle = '#d9d0c3';
  ctx.lineWidth = 1;
  ctx.strokeRect(480, 265, 210, 95);

  ctx.fillStyle = '#2d2822';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`pO₂: ${state.po2.toFixed(0)} mmHg`, 495, 288);
  ctx.fillText(`Blood pH: ${state.ph.toFixed(2)}  (P₅₀ = ${p50.toFixed(1)} mmHg)`, 495, 309);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = '#b4441f';
  ctx.fillText(`Hb Saturation: ${(sat * 100).toFixed(1)}% (${boundCount}/4 O₂)`, 495, 332);
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = '#5a534a';
  ctx.fillText('Click or drag on the graph to set pO₂', 495, 351);
}

function draw() {
  drawPlot();
  drawTetramer();
}

// Interactive pointer drag on the plot
function updatePo2FromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const px = ((e.clientX - rect.left) / rect.width) * W;
  const py = ((e.clientY - rect.top) / rect.height) * H;
  if (px >= PLOT.x0 - 12 && px <= PLOT.x0 + PLOT.w + 12 && py >= PLOT.y0 - 12 && py <= PLOT.y0 + PLOT.h + 12) {
    const clamped = Math.max(0, Math.min(100, ((px - PLOT.x0) / PLOT.w) * 100));
    state.po2 = Math.round(clamped);
    po2Input.value = String(state.po2);
    po2Out.value = `${state.po2} mmHg`;
    draw();
  }
}

canvas.addEventListener('pointerdown', (e) => {
  state.dragging = true;
  updatePo2FromEvent(e);
});
window.addEventListener('pointermove', (e) => {
  if (state.dragging) updatePo2FromEvent(e);
});
window.addEventListener('pointerup', () => {
  state.dragging = false;
});

// Build controls
function makeEl(tag, attrs, text) {
  const el = document.createElement(tag);
  if (attrs) Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  if (text !== undefined) el.textContent = text;
  return el;
}

const po2Label = makeEl('label', {}, 'pO₂ ');
const po2Input = makeEl('input', { type: 'range', min: '0', max: '100', step: '1', value: String(state.po2) });
const po2Out = makeEl('output', {}, `${state.po2} mmHg`);
po2Input.addEventListener('input', () => {
  state.po2 = Number(po2Input.value);
  po2Out.value = `${state.po2} mmHg`;
  draw();
});
po2Label.append(po2Input, ' ', po2Out);

const phLabel = makeEl('label', {}, 'Blood pH ');
const phInput = makeEl('input', { type: 'range', min: '7.00', max: '7.60', step: '0.02', value: state.ph.toFixed(2) });
const phOut = makeEl('output', {}, state.ph.toFixed(2));
phInput.addEventListener('input', () => {
  state.ph = Number(phInput.value);
  phOut.value = state.ph.toFixed(2);
  draw();
});
phLabel.append(phInput, ' ', phOut);

const mbLabel = makeEl('label', {});
const mbCheck = makeEl('input', { type: 'checkbox' });
mbCheck.checked = state.showMyoglobin;
mbCheck.addEventListener('change', () => {
  state.showMyoglobin = mbCheck.checked;
  draw();
});
mbLabel.append(mbCheck, ' Myoglobin curve');

const lungsBtn = makeEl('button', { type: 'button' }, 'Lungs (100 mmHg, pH 7.4)');
lungsBtn.addEventListener('click', () => {
  state.po2 = 100;
  state.ph = 7.4;
  po2Input.value = '100';
  po2Out.value = '100 mmHg';
  phInput.value = '7.40';
  phOut.value = '7.40';
  draw();
});

const muscleBtn = makeEl('button', { type: 'button' }, 'Active muscle (25 mmHg, pH 7.2)');
muscleBtn.addEventListener('click', () => {
  state.po2 = 25;
  state.ph = 7.2;
  po2Input.value = '25';
  po2Out.value = '25 mmHg';
  phInput.value = '7.20';
  phOut.value = '7.20';
  draw();
});

controls.append(po2Label, phLabel, mbLabel, lungsBtn, muscleBtn);
draw();
