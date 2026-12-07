// Minimal GitHub REST client for the build and the digest (Node's fetch, token from env).
const API = 'https://api.github.com';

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
