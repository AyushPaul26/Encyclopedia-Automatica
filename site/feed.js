// The feed page: an endless list of entries, ordered for this reader by feed-rank.js.
//
// Nothing leaves the browser (the page's CSP forbids every network request). What the
// reader opens, lingers on, and marks "more" or "less" is kept in localStorage under
// `automatica-feed`, and the reset button deletes it. The index is embedded in the page
// as <script type="application/json" id="feed-data">. See docs/design/feed.md.
(() => {
  const list = document.getElementById('feed');
  const dataEl = document.getElementById('feed-data');
  const F = globalThis.AutomaticaFeed;
  if (!list || !dataEl || !F) return;

  const data = JSON.parse(dataEl.textContent);
  const KEY = 'automatica-feed';
  const READ_KEY = 'automatica-read'; // written by site.js on every entry page
  const BATCH = 6;
  const today = () => Math.floor(Date.now() / 86400000);
  const areaLabel = new Map(data.areas);

  // ---- Storage (it can be missing, full or blocked: the feed then simply doesn't learn) ----
  const get = (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  let profile = F.loadProfile(get(KEY));
  let read = [];
  try {
    const r = JSON.parse(get(READ_KEY) || '[]');
    if (Array.isArray(r)) read = r.filter((s) => typeof s === 'string');
  } catch {}
  let saveTimer;
  const saveNow = () => {
    clearTimeout(saveTimer);
    try {
      localStorage.setItem(KEY, JSON.stringify(profile));
    } catch {}
  };
  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 400);
  };

  // ---- Small DOM helpers. Titles and summaries come from strangers: text only, never HTML. ----
  const el = (tag, attrs = {}, ...children) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') n.className = v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
    return n;
  };
  const status = document.getElementById('feed-status');
  const say = (text) => {
    if (status) status.textContent = text;
  };

  const WHY = {
    because: (w) => `Because you read ${w.title}`,
    more: (w) => `More like ${w.title}`,
    new: () => 'New this week',
    explore: () => 'Something different',
    demo: () => 'Has a demo to play with',
    linked: () => 'Many entries point here',
    again: () => 'You’ve read this one',
    pick: () => 'From the shelves',
  };

  // ---- Cards ----
  const shown = new Set(); // slugs on screen, entries and wanted alike
  let serial = 0;

  function entryCard(card) {
    const it = card.item;
    const href = `${data.base}entries/${it.s}/`;
    const id = `feed-card-${++serial}`;
    const title = el('a', { href, 'data-open': it.s }, it.t);

    let hook = null;
    if (it.h) {
      const m = /^([\s\S]*?)\*\*([^*\n]+?)\*\*([\s\S]*)$/.exec(it.h);
      hook = el('p', { class: 'feed-hook' }, el('span', { class: 'feed-dyk' }, 'Did you know '), '… that ', ...(m ? [m[1], el('b', {}, m[2]), m[3]] : [it.h]), '?');
    }

    const more = el('button', { type: 'button', class: 'feed-vote', 'aria-pressed': 'false' }, 'More like this');
    const less = el('button', { type: 'button', class: 'feed-vote', 'aria-pressed': 'false' }, 'Less like this');
    const current = profile.items[it.s]?.m || 0;
    if (current === 1) more.setAttribute('aria-pressed', 'true');

    const article = el(
      'article',
      { class: `feed-card area-${it.a}${card.read ? ' is-read' : ''}`, 'aria-labelledby': id, 'data-slug': it.s },
      el('p', { class: 'feed-why' }, WHY[card.why.kind]?.(card.why) || WHY.pick()),
      el('h2', { id }, title, it.k ? el('span', { class: 'kind-label' }, ` ${it.k}`) : null),
      hook,
      el('p', { class: 'feed-summary' }, it.d),
      el(
        'p',
        { class: 'feed-meta' },
        el('span', { class: 'feed-area' }, areaLabel.get(it.a) || 'Other subjects'),
        ...it.g.slice(0, 4).map((t) => el('span', { class: 'tag' }, t)),
      ),
      el(
        'p',
        { class: 'feed-actions' },
        el('a', { class: 'button', href, 'data-open': it.s }, it.m ? '▶ Read and play' : 'Read'),
        more,
        less,
      ),
    );

    const vote = (value) => {
      const now = profile.items[it.s]?.m || 0;
      const next = now === value ? 0 : value;
      F.record(profile, it.s, next === 1 ? 'more' : next === -1 ? 'less' : 'neutral', today());
      saveNow();
      more.setAttribute('aria-pressed', String(next === 1));
      less.setAttribute('aria-pressed', String(next === -1));
      article.classList.toggle('is-less', next === -1);
      say(next === 1 ? `More like ${it.t}: noted.` : next === -1 ? `Less like ${it.t}: noted.` : `Cleared for ${it.t}.`);
      rerank();
      renderPanel();
    };
    more.addEventListener('click', () => vote(1));
    less.addEventListener('click', () => vote(-1));
    watch(article, it.s);
    return el('li', {}, article);
  }

  function wantedCard(card) {
    const w = card.wanted;
    const id = `feed-card-${++serial}`;
    return el(
      'li',
      {},
      el(
        'article',
        { class: 'feed-card feed-wanted', 'aria-labelledby': id },
        el('p', { class: 'feed-why' }, 'Not written yet'),
        el('h2', { id }, el('a', { class: 'missing', href: `${data.base}wanted/#${w.s}` }, w.t)),
        el('p', { class: 'feed-summary' }, w.f ? `${w.f} ${w.f === 1 ? 'entry links' : 'entries link'} to this one, and nobody has written it. It could be yours.` : 'This entry is on the wanted list, and nobody has written it. It could be yours.'),
        el('p', { class: 'feed-actions' }, el('a', { class: 'button ghost', href: `${data.repo}/blob/main/CONTRIBUTING.md` }, 'How to write it')),
      ),
    );
  }

  // ---- What the reader looks at: a card counts as seen after a second on screen ----
  const visibleSince = new Map(); // article -> time it came on screen
  const counted = new Set(); // slugs already counted as seen in this visit
  const settle = (article, slug) => {
    const since = visibleSince.get(article);
    if (since === undefined) return;
    visibleSince.delete(article);
    const seconds = (performance.now() - since) / 1000;
    if (seconds < 1) return;
    if (!counted.has(slug)) {
      counted.add(slug);
      F.record(profile, slug, 'seen', today());
    }
    F.record(profile, slug, ['dwell', Math.min(seconds, 120)], today());
    save();
  };
  const observer =
    'IntersectionObserver' in window
      ? new IntersectionObserver(
          (records) => {
            for (const r of records) {
              const slug = r.target.dataset.slug;
              if (r.isIntersecting) visibleSince.set(r.target, performance.now());
              else settle(r.target, slug);
            }
          },
          { threshold: 0.6 },
        )
      : null;
  const watch = (article) => observer?.observe(article);
  const settleAll = () => {
    for (const article of [...visibleSince.keys()]) settle(article, article.dataset.slug);
    saveNow();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') settleAll();
    else for (const a of list.querySelectorAll('.feed-card[data-slug]')) if (isOnScreen(a)) visibleSince.set(a, performance.now());
  });
  addEventListener('pagehide', settleAll);
  const isOnScreen = (node) => {
    const r = node.getBoundingClientRect();
    return r.top < innerHeight * 0.4 && r.bottom > innerHeight * 0.6;
  };

  // Opening an entry is the strongest thing we see. Recorded before the page changes.
  list.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[data-open]');
    if (!a) return;
    F.record(profile, a.dataset.open, 'open', today());
    saveNow();
  });

  // ---- The session: a ranking over what isn't on screen yet ----
  const seed = (Math.random() * 2 ** 32) >>> 0;
  let session;
  const rerank = () => {
    session = F.session(data, profile, { read, day: today(), seed, exclude: [...shown] });
  };
  rerank();

  const more = document.getElementById('feed-more');
  const end = document.getElementById('feed-end');
  function load() {
    const cards = session.next(BATCH);
    list.setAttribute('aria-busy', 'true');
    for (const card of cards) {
      shown.add(card.type === 'entry' ? card.item.s : card.wanted.s);
      list.append(card.type === 'entry' ? entryCard(card) : wantedCard(card));
    }
    list.setAttribute('aria-busy', 'false');
    const done = session.remaining() === 0;
    if (more) more.hidden = done;
    if (end) end.hidden = !done;
    return cards.length;
  }

  list.textContent = '';
  load();
  more?.addEventListener('click', () => {
    const first = list.children.length;
    if (load()) list.children[first]?.querySelector('a')?.focus();
  });
  // Endless scrolling: load the next batch when the button comes near the screen.
  if (more && 'IntersectionObserver' in window) {
    new IntersectionObserver((records) => records.some((r) => r.isIntersecting) && load(), { rootMargin: '600px 0px' }).observe(more);
  }

  // ---- "What this feed knows about you" ----
  const panel = document.getElementById('feed-knows');
  function renderPanel() {
    if (!panel) return;
    const s = F.summary(data, profile, read);
    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    const lines = [
      `${plural(s.opened, 'entry', 'entries')} you have opened`,
      `${plural(s.more, 'entry', 'entries')} marked “more like this”, ${s.less} marked “less like this”`,
      `${plural(s.shown, 'card', 'cards')} it has shown you here`,
    ];
    if (s.areas.length) lines.push(`Subjects it thinks you like, most first: ${s.areas.map(([a]) => areaLabel.get(a) || 'Other subjects').join(', ')}`);
    panel.textContent = '';
    panel.append(el('ul', {}, ...lines.map((t) => el('li', {}, t))));
  }
  renderPanel();

  document.getElementById('feed-reset')?.addEventListener('click', () => {
    profile = F.emptyProfile();
    visibleSince.clear();
    counted.clear();
    try {
      localStorage.removeItem(KEY);
    } catch {}
    shown.clear();
    list.textContent = '';
    rerank();
    load();
    renderPanel();
    say('The feed has forgotten what it learned. Entries you have read are still marked as read.');
  });
})();
