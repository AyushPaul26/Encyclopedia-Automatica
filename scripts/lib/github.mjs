// Minimal GitHub REST client. No dependencies: runs in privileged jobs without npm install.

const API = (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/$/, '');

export function client(token = process.env.GITHUB_TOKEN, repo = process.env.GITHUB_REPOSITORY) {
  if (!token) throw new Error('GITHUB_TOKEN is not set');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '')) throw new Error('GITHUB_REPOSITORY is not set');

  async function request(method, path, body) {
    const url = path.startsWith('http') ? path : `${API}${path.replace('{repo}', repo)}`;
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      // Back off on secondary rate limits.
      if ((res.status === 403 || res.status === 429) && attempt < 3 && res.headers.get('retry-after')) {
        await new Promise((r) => setTimeout(r, Number(res.headers.get('retry-after')) * 1000));
        continue;
      }
      const text = await res.text();
      const data = text ? JSON.parse(text) : null;
      return { status: res.status, ok: res.ok, data, link: res.headers.get('link') };
    }
  }

  async function paginate(path, max = 1000) {
    const items = [];
    let url = `${path}${path.includes('?') ? '&' : '?'}per_page=100`;
    while (url && items.length < max) {
      const res = await request('GET', url);
      if (!res.ok) throw new Error(`GET ${url}: ${res.status} ${JSON.stringify(res.data)}`);
      items.push(...res.data);
      url = /<([^>]+)>;\s*rel="next"/.exec(res.link || '')?.[1] || null;
    }
    return items;
  }

  return { repo, request, paginate };
}
