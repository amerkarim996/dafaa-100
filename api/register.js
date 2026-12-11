import {
  json, readBody, validateStudent, loadSettings, attemptKey,
  findExamById, hash
} from './_lib.js';
import { getJson, putJson, isConfigured } from './_gh.js';
import crypto from 'node:crypto';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'method not allowed' });
  if (!isConfigured()) return json(res, 503, { ok: false, code: 'not_configured', error: 'السيرفر مش متظبط (مفيش مخزن سجلات).' });

  const body = readBody(req);
  const v = validateStudent({ name: body.name, phone: body.phone });
  if (!v.ok) return json(res, 400, { ok: false, code: 'invalid', error: v.error });

  const TRACKS = ['علمي رياضة', 'علمي علوم', 'أدبي'];
  const track = String(body.track || '').trim();
  if (!TRACKS.includes(track)) {
    return json(res, 400, { ok: false, code: 'track', error: 'اختار المسار: علمي رياضة أو علمي علوم أو أدبي.' });
  }
  const examId = String(body.examId || '');
  const exam = await findExamById(examId);
  if (!exam) return json(res, 404, { ok: false, code: 'no_exam', error: 'الامتحان ده مش موجود.' });

  const settings = await loadSettings();
  if (settings.open === false) {
    return json(res, 403, { ok: false, code: 'closed', error: 'التسجيل مقفول حاليًا. جرّب تاني بعدين.' });
  }

  const attemptId = attemptKey(v.phone, exam.id, settings.entryPolicy);
  const path = `records/${attemptId}.json`;

  const existing = await getJson(path);
  if (existing) {
    return json(res, 409, {
      ok: false, code: 'used',
      error: 'الرقم ده دخل قبل كده — الدخول مرة واحدة بس لكل طالب.'
    });
  }

  const token = crypto.randomBytes(18).toString('hex');
  const record = {
    attemptId,
    name: v.name,
    phone: v.phone,
    examId: exam.id,
    examTitle: exam.title,
    track,
    startedAt: new Date().toISOString(),
    tokenHash: hash(token),
    tabSwitches: 0,
    submittedAt: null
  };

  try {
    await putJson(path, record, `register ${exam.id} ${attemptId.slice(0, 8)}`);
  } catch (e) {
    if (e.status === 422) {
      return json(res, 409, { ok: false, code: 'used', error: 'الرقم ده دخل قبل كده — الدخول مرة واحدة بس لكل طالب.' });
    }
    return json(res, 502, { ok: false, code: 'store', error: 'تعذر تسجيل الدخول على السيرفر. جرّب تاني.' });
  }

  return json(res, 200, {
    ok: true,
    attemptId,
    token,
    startedAt: record.startedAt,
    deadline: new Date(new Date(record.startedAt).getTime() + Number(exam.durationMinutes || 30) * 60000).toISOString(),
    exam: { id: exam.id, title: exam.title, durationMinutes: exam.durationMinutes, questionCount: exam.questions.length }
  });
}
