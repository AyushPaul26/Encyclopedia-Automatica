// Client-side filter for the All entries page. No network, no storage.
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
  // Arriving from the main page's search box with ?q=…
  const q = new URLSearchParams(location.search).get('q');
  if (q) {
    input.value = q;
    input.dispatchEvent(new Event('input'));
  }
})();

// Main page search: jump straight to an entry whose title matches, otherwise filter the full list.
(() => {
  const input = document.getElementById('mp-find');
  if (!input) return;
  const titles = new Map([...document.querySelectorAll('#mp-titles option')].map((o) => [o.value.toLowerCase(), o.dataset.href]));
  const go = () => {
    const v = input.value.trim();
    if (!v) return;
    location.href = titles.get(v.toLowerCase()) || `${input.dataset.all}?q=${encodeURIComponent(v)}`;
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      go();
    }
  });
  // Picking a suggestion from the list goes straight there.
  input.addEventListener('change', () => titles.has(input.value.trim().toLowerCase()) && go());
  document.getElementById('mp-go')?.addEventListener('click', go);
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

// Select text in an entry to open a pre-filled GitHub issue: request an article,
// ask for a citation, or report incorrect information. Nothing is sent from this
// page: the buttons are plain links that open GitHub's issue form in a new tab,
// where the reader reviews and submits it.
(() => {
  const article = document.querySelector('article.entry[data-slug]');
  const prose = article && article.querySelector('.prose');
  if (!prose) return;
  const { slug, title, repo, lang } = article.dataset;
  const page = location.origin + location.pathname;
  const MAX = 600;

  const bar = document.createElement('div');
  bar.className = 'select-bar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Open an issue about the selected text');
  bar.hidden = true;
  const actions = [
    ['article', 'Request an article'],
    ['citation', 'Needs a citation'],
    ['incorrect', 'Report incorrect'],
  ];
  const links = {};
  for (const [key, label] of actions) {
    const a = document.createElement('a');
    a.textContent = label;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.dataset.action = key;
    links[key] = a;
    bar.append(a);
  }
  document.body.append(bar);

  const idify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 60);
  const oneLine = (s) => s.replace(/\s+/g, ' ').trim();
  const clip = (s, n = MAX) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  const quote = (s) => clip(oneLine(s)).replace(/^/gm, '> ');
  const issueUrl = (template, fields) => {
    const q = new URLSearchParams({ template, ...fields });
    return `${repo}/issues/new?${q.toString()}`;
  };

  function sentenceAround(range) {
    // The whole block (paragraph or list item) the selection starts in, for context.
    let node = range.startContainer;
    while (node && node !== prose && !(node.nodeType === 1 && /^(P|LI|BLOCKQUOTE|TD|H[2-4])$/.test(node.nodeName))) node = node.parentNode;
    return node && node !== prose ? oneLine(node.textContent) : '';
  }

  function update() {
    const sel = getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return hide();
    const range = sel.getRangeAt(0);
    if (!prose.contains(range.commonAncestorContainer)) return hide();
    const text = oneLine(sel.toString());
    if (text.length < 2) return hide();

    const context = sentenceAround(range);
    const where = `[${title}](${page})${lang !== 'en' ? ` (${lang})` : ''}`;
    const entryField = `entries/${slug}/ — ${page}`;

    // A selection inside a red link already knows the slug it wants.
    const anchor = (range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement)?.closest('a.missing');
    const wantedSlug = anchor ? decodeURIComponent((anchor.getAttribute('href') || '').split('#')[1] || '') : '';
    const term = clip(text, 80);

    links.article.href = issueUrl('1-propose-entry.yml', {
      title: `Write an entry: ${term}`,
      term,
      slug: wantedSlug || idify(term),
      why: `Mentioned in ${where}:\n\n${quote(context || text)}`,
    });
    links.citation.href = issueUrl('3-citation-problem.yml', {
      title: `[citation] ${slug}: citation needed`,
      entry: entryField,
      claim: quote(text),
      evidence: `This claim has no source that backs it.${context && context !== text ? `\n\nContext:\n${quote(context)}` : ''}`,
    });
    links.incorrect.href = issueUrl('2-article-problem.yml', {
      title: `[article review] ${slug}: incorrect information`,
      entry: entryField,
      where: `${quote(text)}${context && context !== text ? `\n\nIn:\n${quote(context)}` : ''}\n\nWhat's wrong: `,
    });

    // An article topic is a term, not a sentence.
    links.article.hidden = text.length > 60 && !wantedSlug;

    const rect = range.getBoundingClientRect();
    bar.hidden = false;
    const w = bar.offsetWidth, h = bar.offsetHeight;
    const above = rect.top > h + 12;
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - w / 2), document.documentElement.clientWidth - w - 8);
    bar.style.left = `${left + scrollX}px`;
    bar.style.top = `${(above ? rect.top - h - 8 : rect.bottom + 8) + scrollY}px`;
  }
  function hide() {
    bar.hidden = true;
  }

  let timer;
  document.addEventListener('selectionchange', () => {
    clearTimeout(timer);
    timer = setTimeout(update, 180);
  });
  document.addEventListener('keydown', (e) => e.key === 'Escape' && hide());
  bar.addEventListener('click', () => setTimeout(hide, 0));
})();

// Learning paths: remember which entries this browser has read (this browser only, nothing is sent
// anywhere), and mark them on path pages, path cards and the dots under each entry.
(() => {
  const KEY = 'automatica-read';
  let read = new Set();
  try {
    read = new Set(JSON.parse(localStorage.getItem(KEY) || '[]'));
  } catch {}
  const here = document.querySelector('article.entry[data-slug]')?.dataset.slug;
  if (here && !read.has(here)) {
    read.add(here);
    try {
      localStorage.setItem(KEY, JSON.stringify([...read]));
    } catch {}
  }
  for (const el of document.querySelectorAll('.path-dots li[data-slug], .path-steps li[data-slug]')) {
    if (!read.has(el.dataset.slug)) continue;
    el.classList.add('read');
    el.querySelector('.read-mark')?.removeAttribute('hidden');
  }
  // "· you've read 2 of 5" on path pages and cards.
  for (const scope of [...document.querySelectorAll('.path-card'), document.querySelector('.path-steps')?.parentElement].filter(Boolean)) {
    const out = scope.querySelector('.path-progress');
    if (!out) continue;
    const steps = scope.matches('.path-card')
      ? (scope.dataset.steps || '').split(' ').filter(Boolean)
      : [...scope.querySelectorAll('.path-steps li.step:not(.missing)')].map((li) => li.dataset.slug);
    const n = steps.filter((s) => read.has(s)).length;
    if (n) out.textContent = ` · you've read ${n} of ${steps.length}`;
  }
})();
