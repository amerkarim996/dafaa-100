import { json } from './_lib.js';
import { isConfigured, listDir } from './_gh.js';

export default async function handler(req, res) {
  const configured = isConfigured();
  const out = { ok: true, mode: 'server', configured, service: 'da100-exams', time: new Date().toISOString() };
  if (configured) {
    try {
      const entries = await listDir('records');
      out.stats = { students: entries.filter((e) => e.name.endsWith('.json')).length };
    } catch (e) {
      out.stats = {};
      out.store_error = String(e.message || e);
    }
  }
  return json(res, 200, out);
}
