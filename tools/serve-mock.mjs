// سيرفر تطوير: ستاتيك + نفس معالجات api/ مع مخزن GitHub وهمي في الذاكرة
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const PORT = Number(process.env.PORT || 4177);
process.env.RECORDS_OWNER = 'mock-owner';
process.env.RECORDS_REPO = 'mock-records';
process.env.RECORDS_TOKEN = 'mock-token';
process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'test-admin-pass';

const store = new Map();
const shaOf = (s) => crypto.createHash('sha1').update(s).digest('hex');
globalThis.fetch = async (url, init = {}) => {
  const m = new URL(String(url)).pathname.match(/^\/repos\/[^/]+\/[^/]+\/contents\/(.+)$/);
  if (!m) return new Response('{}', { status: 404 });
  const p = decodeURIComponent(m[1]);
  const method = (init.method || 'GET').toUpperCase();
  const body = init.body ? JSON.parse(init.body) : null;
  if (method === 'GET') {
    const e = store.get(p);
    if (!e) {
      const prefix = p.endsWith('/') ? p : p + '/';
      const names = [...store.keys()].filter((k) => k.startsWith(prefix) && !k.slice(prefix.length).includes('/'));
      if (names.length) return new Response(JSON.stringify(names.map((k) => ({ name: k.slice(prefix.length) }))), { status: 200 });
      return new Response('{"message":"Not Found"}', { status: 404 });
    }
    return new Response(JSON.stringify({ content: Buffer.from(e.content).toString('base64'), sha: e.sha }), { status: 200 });
  }
  if (method === 'PUT') {
    const e = store.get(p);
    if (e && body.sha !== e.sha) return new Response('{"message":"sha"}', { status: 422 });
    const text = Buffer.from(body.content, 'base64').toString('utf8');
    store.set(p, { content: text, sha: shaOf(text + Math.random()) });
    return new Response('{"ok":true}', { status: 200 });
  }
  if (method === 'DELETE') { store.delete(p); return new Response('{"ok":true}', { status: 200 }); }
  return new Response('{}', { status: 405 });
};

const handlers = {
  health: (await import('../api/health.js')).default,
  register: (await import('../api/register.js')).default,
  submit: (await import('../api/submit.js')).default,
  exams: (await import('../api/exams.js')).default,
  verify: (await import('../api/verify.js')).default,
  certificate: (await import('../api/certificate.js')).default,
  admin: (await import('../api/admin.js')).default
};

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };

http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url.startsWith('/api/')) {
    const name = url.slice(5).replace(/\/$/, '');
    const query = Object.fromEntries(new URL('http://x' + (req.url || '/')).searchParams);
    const handler = handlers[name];
    if (!handler) { res.writeHead(404).end('{}'); return; }
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      let body = {};
      try { body = raw ? JSON.parse(raw) : {}; } catch {}
      const fakeReq = { method: req.method, body, query };
      const fakeRes = {
        statusCode: 200,
        status(c) { this.statusCode = c; return this; },
        setHeader() { return this; },
        end(payload) { if (!res.headersSent) res.writeHead(this.statusCode, { 'content-type': this.ctype || 'application/json; charset=utf-8' }); res.end(payload || '{}'); },
        setHeader(k, v) { if (k.toLowerCase() === 'content-type') this.ctype = v; return this; }
      };
      Promise.resolve(handler(fakeReq, fakeRes)).catch((e) => { res.writeHead(500); res.end(JSON.stringify({ ok: false, error: String(e) })); });
    });
    return;
  }
  let file = path.join(ROOT, url === '/' ? 'index.html' : url);
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404).end('not found'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log('mock server on ' + PORT));
