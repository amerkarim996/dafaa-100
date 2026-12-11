// تخزين السجلات في مستودع GitHub خاص (بدون قاعدة بيانات خارجية)
const BASE = 'https://api.github.com';

function cfg() {
  const owner = process.env.RECORDS_OWNER;
  const repo = process.env.RECORDS_REPO;
  const token = process.env.RECORDS_TOKEN;
  if (!owner || !repo || !token) {
    const err = new Error('records store not configured');
    err.code = 'not_configured';
    throw err;
  }
  return { owner, repo, token };
}

async function req(path, init = {}) {
  const { owner, repo, token } = cfg();
  const url = `${BASE}/repos/${owner}/${repo}/contents/${path}`;
  return fetch(url, {
    ...init,
    cache: 'no-store',
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'da100-platform',
      ...(init.headers || {})
    }
  });
}

export async function getJson(path) {
  const res = await req(path);
  if (res.status === 404) return null;
  if (!res.ok) {
    const detail = await res.text();
    const err = new Error(`records read failed (${res.status})`);
    err.detail = detail.slice(0, 300);
    throw err;
  }
  const body = await res.json();
  const text = Buffer.from(body.content || '', 'base64').toString('utf8');
  return { data: JSON.parse(text || 'null'), sha: body.sha };
}

export async function putJson(path, obj, message, sha) {
  const payload = {
    message: message || 'update',
    content: Buffer.from(JSON.stringify(obj, null, 2)).toString('base64')
  };
  if (sha) payload.sha = sha;
  const res = await req(path, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const detail = await res.text();
    const err = new Error(`records write failed (${res.status})`);
    err.status = res.status;
    err.detail = detail.slice(0, 300);
    throw err;
  }
  return res.json();
}

export async function listDir(path) {
  const res = await req(path);
  if (res.status === 404) return [];
  if (!res.ok) {
    const detail = await res.text();
    const err = new Error(`records list failed (${res.status})`);
    err.detail = detail.slice(0, 300);
    throw err;
  }
  const body = await res.json();
  return Array.isArray(body) ? body : [];
}

export async function deleteFile(path, sha, message) {
  const res = await req(path, {
    method: 'DELETE',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message: message || 'delete', sha })
  });
  if (!res.ok && res.status !== 404) {
    const detail = await res.text();
    const err = new Error(`records delete failed (${res.status})`);
    err.detail = detail.slice(0, 300);
    throw err;
  }
  return true;
}

export function isConfigured() {
  return Boolean(process.env.RECORDS_OWNER && process.env.RECORDS_REPO && process.env.RECORDS_TOKEN);
}
