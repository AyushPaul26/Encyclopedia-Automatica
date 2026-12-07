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

/**
 * A smaller interface for read-mostly jobs (the build's contributors page, the weekly
 * digest): paths name the repository themselves, errors throw, and a missing token is
 * allowed for public reads.
 */
export function github(token = process.env.GITHUB_TOKEN) {
  const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  const request = async (method, path, body) => {
    const res = await fetch(path.startsWith('http') ? path : `${API}${path}`, { method, headers: { ...headers, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    return { data: res.status === 204 ? null : await res.json(), link: res.headers.get('link') || '' };
  };
  return {
    get: async (path) => (await request('GET', path)).data,
    post: async (path, body) => (await request('POST', path, body)).data,
    patch: async (path, body) => (await request('PATCH', path, body)).data,
    /** Every page of a list endpoint (follows Link: rel="next"), up to `max` items. */
    async all(path, max = 3000) {
      const out = [];
      let url = `${path}${path.includes('?') ? '&' : '?'}per_page=100`;
      while (url && out.length < max) {
        const { data, link } = await request('GET', url);
        out.push(...data);
        url = /<([^>]+)>;\s*rel="next"/.exec(link)?.[1] || null;
      }
      return out;
    },
  };
}
