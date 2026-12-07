// Interactive graph of entries. No dependencies, no network: the data is embedded
// in the page as <script type="application/json" id="graph-data">.
(() => {
  const svg = document.getElementById('graph');
  const dataEl = document.getElementById('graph-data');
  if (!svg || !dataEl) return;

  const NS = 'http://www.w3.org/2000/svg';
  const data = JSON.parse(dataEl.textContent);
  const tip = document.getElementById('graph-tip');
  const find = document.getElementById('graph-find');
  const showMissing = document.getElementById('graph-missing');
  const legend = document.getElementById('graph-legend');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const el = (name, attrs = {}, parent) => {
    const n = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (parent) parent.appendChild(n);
    return n;
  };

  // ---- Model -------------------------------------------------------------
  const nodes = data.nodes.map((n, i) => {
    const a = (i / data.nodes.length) * Math.PI * 2;
    const r = 120 + (i % 7) * 18;
    return { ...n, x: Math.cos(a) * r, y: Math.sin(a) * r, vx: 0, vy: 0, fixed: false, r: n.missing ? 5 : 7 + Math.sqrt(n.in) * 3.2 };
  });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const edges = data.edges.map((e) => ({ ...e, a: byId.get(e.s), b: byId.get(e.t) })).filter((e) => e.a && e.b);
  const neighbours = new Map(nodes.map((n) => [n.id, new Set()]));
  for (const e of edges) {
    neighbours.get(e.a.id).add(e.b.id);
    neighbours.get(e.b.id).add(e.a.id);
  }
  const visible = (n) => !n.missing || showMissing.checked;

  // ---- View --------------------------------------------------------------
  let W = 800, H = 560;
  const view = { x: 0, y: 0, k: 1 };
  const root = el('g', {}, svg);
  const edgeLayer = el('g', { class: 'edges' }, root);
  const nodeLayer = el('g', { class: 'nodes' }, root);

  for (const e of edges) e.line = el('line', { class: `edge ${e.k}${e.b.missing ? ' to-missing' : ''}` }, edgeLayer);
  for (const n of nodes) {
    n.g = el('g', { class: `node area-${n.area || 'missing'}${n.missing ? ' missing' : ''}`, tabindex: '0', role: 'link', 'aria-label': n.missing ? `${n.title} (not written yet)` : n.title }, nodeLayer);
    n.circle = el('circle', { r: n.r }, n.g);
    el('circle', { r: n.r + 8, class: 'hit' }, n.g);
    if (n.demo) el('circle', { r: 2.4, class: 'demo-dot' }, n.g);
    n.label = el('text', { dy: n.r + 13, 'text-anchor': 'middle' }, n.g);
    n.label.textContent = n.title;
  }

  for (const [key, label] of [...data.areas, ['missing', 'Not written yet']]) {
    if (!nodes.some((n) => (n.area || 'missing') === key)) continue;
    const li = document.createElement('li');
    li.innerHTML = `<span class="swatch area-${key}"></span>`;
    li.append(label);
    legend.append(li);
  }

  function resize() {
    const r = svg.getBoundingClientRect();
    W = r.width || 800;
    H = r.height || 560;
    svg.setAttribute('viewBox', `${-W / 2} ${-H / 2} ${W} ${H}`);
  }
  function applyView() {
    root.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.k})`);
    svg.classList.toggle('zoomed-out', view.k < 0.6);
    svg.classList.toggle('zoomed-in', view.k > 1.3);
  }
  function draw() {
    for (const e of edges) {
      const show = visible(e.a) && visible(e.b);
      e.line.style.display = show ? '' : 'none';
      if (!show) continue;
      e.line.setAttribute('x1', e.a.x.toFixed(1));
      e.line.setAttribute('y1', e.a.y.toFixed(1));
      e.line.setAttribute('x2', e.b.x.toFixed(1));
      e.line.setAttribute('y2', e.b.y.toFixed(1));
    }
    for (const n of nodes) {
      n.g.style.display = visible(n) ? '' : 'none';
      n.g.setAttribute('transform', `translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})`);
    }
  }

  // ---- Physics: repulsion, springs along links, gentle pull to the centre ----
  let alpha = 1;
  function tick() {
    const live = nodes.filter(visible);
    for (let i = 0; i < live.length; i++) {
      const a = live[i];
      for (let j = i + 1; j < live.length; j++) {
        const b = live[j];
        let dx = b.x - a.x, dy = b.y - a.y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 0.01) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 0.25; }
        if (d2 > 250000) continue;
        const f = (2400 * alpha) / d2;
        const d = Math.sqrt(d2);
        a.vx -= (dx / d) * f; a.vy -= (dy / d) * f;
        b.vx += (dx / d) * f; b.vy += (dy / d) * f;
      }
    }
    for (const e of edges) {
      if (!visible(e.a) || !visible(e.b)) continue;
      const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const rest = e.k === 'link' ? 90 : 120;
      const f = (d - rest) * 0.02 * alpha * (e.k === 'link' ? 1 : 0.5);
      e.a.vx += (dx / d) * f; e.a.vy += (dy / d) * f;
      e.b.vx -= (dx / d) * f; e.b.vy -= (dy / d) * f;
    }
    for (const n of live) {
      n.vx -= n.x * 0.004 * alpha;
      n.vy -= n.y * 0.004 * alpha;
      if (n.fixed) { n.vx = n.vy = 0; continue; }
      n.vx *= 0.6; n.vy *= 0.6;
      n.x += n.vx; n.y += n.vy;
    }
    alpha *= 0.985;
  }
  let running = false;
  function run() {
    if (running) return;
    running = true;
    const step = () => {
      for (let i = 0; i < (reduceMotion ? 40 : 2); i++) tick();
      draw();
      if (alpha > 0.02) requestAnimationFrame(step);
      else running = false;
    };
    requestAnimationFrame(step);
  }
  function reheat(a = 0.5) {
    alpha = Math.max(alpha, a);
    run();
  }

  // ---- Highlight, tooltip, focus ------------------------------------------
  function highlight(n) {
    svg.classList.toggle('has-focus', !!n);
    const near = n ? neighbours.get(n.id) : null;
    for (const m of nodes) m.g.classList.toggle('lit', !!n && (m === n || near.has(m.id)));
    for (const e of edges) e.line.classList.toggle('lit', !!n && (e.a === n || e.b === n));
  }
  function showTip(n, evt) {
    if (!n) { tip.hidden = true; return; }
    tip.textContent = '';
    const b = document.createElement('strong');
    b.textContent = n.title;
    tip.append(b);
    const p = document.createElement('span');
    p.textContent = n.missing ? 'Not written yet. Click to see what is wanted.' : `${n.summary || ''}${n.demo ? ' · has a demo' : ''}`;
    tip.append(p);
    const box = svg.parentElement.getBoundingClientRect();
    tip.style.left = `${Math.min(evt.clientX - box.left + 14, box.width - 260)}px`;
    tip.style.top = `${evt.clientY - box.top + 14}px`;
    tip.hidden = false;
  }
  function open(n) {
    location.href = n.missing ? `${data.base}wanted/#${n.id}` : `${data.base}entries/${n.id}/`;
  }
  function fit() {
    const live = nodes.filter(visible);
    if (!live.length) return;
    const xs = live.map((n) => n.x), ys = live.map((n) => n.y);
    const minX = Math.min(...xs) - 60, maxX = Math.max(...xs) + 60, minY = Math.min(...ys) - 40, maxY = Math.max(...ys) + 50;
    view.k = Math.min(1.6, Math.max(0.2, Math.min(W / (maxX - minX), H / (maxY - minY))));
    view.x = -((minX + maxX) / 2) * view.k;
    view.y = -((minY + maxY) / 2) * view.k;
    applyView();
  }
  function focusOn(n) {
    if (!n) return;
    view.k = Math.max(view.k, 1.4);
    view.x = -n.x * view.k;
    view.y = -n.y * view.k;
    applyView();
    highlight(n);
    n.g.focus({ preventScroll: true });
  }

  // ---- Pointer: drag nodes, pan background, wheel and pinch zoom ----------
  const toGraph = (evt) => {
    const r = svg.getBoundingClientRect();
    const sx = (evt.clientX - r.left) * (W / r.width) - W / 2;
    const sy = (evt.clientY - r.top) * (H / r.height) - H / 2;
    return [(sx - view.x) / view.k, (sy - view.y) / view.k];
  };
  let drag = null;
  const pointers = new Map();
  let pinch = null;

  for (const n of nodes) {
    n.g.addEventListener('pointerenter', (e) => { if (!drag) { highlight(n); showTip(n, e); } });
    n.g.addEventListener('pointermove', (e) => { if (!drag) showTip(n, e); });
    n.g.addEventListener('pointerleave', () => { if (!drag) { highlight(null); showTip(null); } });
    n.g.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      drag = { node: n, moved: false, start: [e.clientX, e.clientY] };
      n.fixed = true;
      svg.setPointerCapture(e.pointerId);
    });
    n.g.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(n); });
    n.g.addEventListener('focus', () => highlight(n));
  }

  svg.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) {
      const [p, q] = [...pointers.values()];
      pinch = { d: Math.hypot(p[0] - q[0], p[1] - q[1]), k: view.k };
      drag = null;
    } else if (!drag) {
      drag = { pan: true, start: [e.clientX, e.clientY], view: { ...view } };
    }
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove', (e) => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && pointers.size === 2) {
      const [p, q] = [...pointers.values()];
      view.k = Math.min(4, Math.max(0.2, pinch.k * (Math.hypot(p[0] - q[0], p[1] - q[1]) / pinch.d)));
      applyView();
      return;
    }
    if (!drag) return;
    if (Math.hypot(e.clientX - drag.start[0], e.clientY - drag.start[1]) > 4) drag.moved = true;
    if (drag.node) {
      [drag.node.x, drag.node.y] = toGraph(e);
      showTip(null);
      reheat(0.3);
      draw();
    } else if (drag.pan) {
      const r = svg.getBoundingClientRect();
      view.x = drag.view.x + (e.clientX - drag.start[0]) * (W / r.width);
      view.y = drag.view.y + (e.clientY - drag.start[1]) * (H / r.height);
      applyView();
    }
  });
  const end = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (drag?.node) {
      drag.node.fixed = false;
      if (!drag.moved) open(drag.node);
      reheat(0.2);
    }
    drag = null;
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  svg.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const [gx, gy] = toGraph(e);
      const k = Math.min(4, Math.max(0.2, view.k * Math.exp(-e.deltaY * 0.0015)));
      view.x -= gx * (k - view.k);
      view.y -= gy * (k - view.k);
      view.k = k;
      applyView();
    },
    { passive: false },
  );

  // ---- Controls -----------------------------------------------------------
  find?.addEventListener('change', () => {
    const q = find.value.trim().toLowerCase();
    const n = nodes.find((m) => m.title.toLowerCase() === q) || nodes.find((m) => m.title.toLowerCase().includes(q));
    if (n && visible(n)) focusOn(n);
  });
  showMissing?.addEventListener('change', () => {
    draw();
    for (let i = 0; i < 150; i++) tick();
    draw();
    fit();
    reheat(0.2);
  });
  document.getElementById('graph-reset')?.addEventListener('click', () => {
    highlight(null);
    fit();
  });
  addEventListener('resize', () => { resize(); applyView(); });

  resize();
  applyView();
  // Settle most of the layout before the first paint, then animate the rest.
  for (let i = 0; i < 300; i++) tick();
  draw();
  fit();
  alpha = Math.min(alpha, 0.15);
  run();
  const fromHash = () => {
    const target = byId.get(decodeURIComponent(location.hash.slice(1)));
    if (target) focusOn(target);
  };
  fromHash();
  addEventListener('hashchange', fromHash);
})();
