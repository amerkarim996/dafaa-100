import { json, customExams } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { ok: false, error: 'method not allowed' });
  try {
    const exams = await customExams();
    return json(res, 200, { ok: true, exams });
  } catch (e) {
    return json(res, 200, { ok: true, exams: [], warning: String(e.message || e) });
  }
}
