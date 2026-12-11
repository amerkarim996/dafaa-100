import { json, listRecords } from './_lib.js';
import { isConfigured } from './_gh.js';

// تحقق عام من شهادة: /api/verify?serial=100-...&code=...
export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { ok: false, error: 'method not allowed' });
  if (!isConfigured()) return json(res, 503, { ok: false, code: 'not_configured', error: 'التحقق غير متاح حاليًا.' });
  const serial = String((req.query && req.query.serial) || '').trim().toUpperCase();
  const code = String((req.query && req.query.code) || '').trim().toUpperCase();
  if (!serial) return json(res, 400, { ok: false, error: 'اكتب رقم الشهادة.' });
  try {
    const records = await listRecords();
    const hit = records.find((r) => r.serial && String(r.serial).toUpperCase() === serial);
    if (!hit) return json(res, 404, { ok: false, valid: false, error: 'مفيش شهادة بالرقم ده.' });
    if (code && String(hit.certificate?.code || '').toUpperCase() !== code) {
      return json(res, 200, { ok: true, valid: false, error: 'كود التحقق مش مطابق لرقم الشهادة.' });
    }
    return json(res, 200, {
      ok: true,
      valid: true,
      certificate: {
        serial: hit.serial,
        code: hit.certificate?.code || null,
        name: hit.name,
        percent: hit.percent,
        examTitle: hit.examTitle,
        issuedAt: hit.submittedAt,
        passMark: hit.passMark
      }
    });
  } catch (e) {
    return json(res, 502, { ok: false, error: 'فشل الوصول للسجلات.' });
  }
}
