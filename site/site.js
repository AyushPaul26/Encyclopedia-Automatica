// Client-side filter for the index page. No network, no storage.
(() => {
  const input = document.getElementById('filter');
  if (!input) return;
  const items = [...document.querySelectorAll('.entries li')];
  const sections = [...document.querySelectorAll('.letter')];
  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    for (const li of items) li.hidden = q !== '' && !li.dataset.filter.includes(q);
    for (const s of sections) s.hidden = !s.querySelector('li:not([hidden])');
  });
})();

// Let demo frames grow to fit their content. Demos run in an opaque-origin sandbox,
// so we only accept a plain number, and only from one of our own demo frames.
(() => {
  const frames = [...document.querySelectorAll('iframe.demo-frame')];
  if (!frames.length) return;
  addEventListener('message', (e) => {
    const frame = frames.find((f) => f.contentWindow === e.source);
    const h = e.data && e.data.automaticaHeight;
    if (!frame || typeof h !== 'number' || !isFinite(h)) return;
    frame.style.height = `${Math.min(Math.max(Math.ceil(h), 200), 1200)}px`;
    frame.style.aspectRatio = 'auto';
  });
})();
