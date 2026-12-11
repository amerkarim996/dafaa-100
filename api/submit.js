import { json, readBody, hash, findExamById, makeSerial } from './_lib.js';
import { getJson, putJson, isConfigured } from './_gh.js';
import { gradeExam } from '../assets/js/grade.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'method not allowed' });
  if (!isConfigured()) return json(res, 503, { ok: false, code: 'not_configured', error: 'السيرفر مش متظبط.' });

  const body = readBody(req);
  const attemptId = String(body.attemptId || '');
  const token = String(body.token || '');
  if (!/^a_[a-f0-9]{24}$/.test(attemptId)) return json(res, 400, { ok: false, error: 'جلسة غير صالحة.' });

  const path = `records/${attemptId}.json`;
  const file = await getJson(path);
  if (!file) return json(res, 404, { ok: false, code: 'not_found', error: 'مفيش جلسة امتحان بالرقم ده.' });
  const record = file.data;

  if (record.tokenHash && hash(token) !== record.tokenHash) {
    return json(res, 403, { ok: false, code: 'bad_token', error: 'جلسة غير صالحة.' });
  }

  // تسليم متكرر: نرجع نفس النتيجة بدل ما نعيد التصحيح
  if (record.submittedAt) {
    return json(res, 200, {
      ok: true,
      alreadySubmitted: true,
      result: {
        correct: record.correct, total: record.total, percent: record.percent,
        passMark: record.passMark, passed: record.passed, review: record.review || []
      },
      certificate: record.certificate || null
    });
  }

  const exam = await findExamById(record.examId);
  if (!exam) return json(res, 409, { ok: false, error: 'الامتحان اتشال من المنصة.' });

  const answers = (body.answers && typeof body.answers === 'object') ? body.answers : {};
  const durationMs = Number(exam.durationMinutes || 30) * 60000;
  const startedMs = new Date(record.startedAt).getTime();
  const elapsedMs = Date.now() - startedMs;
  const autoSubmitted = elapsedMs > durationMs + 15000;
  const result = gradeExam(exam, answers);
  const now = new Date().toISOString();
  const serial = result.passed ? makeSerial() : null;
  const certificate = result.passed
    ? {
        serial,
        name: record.name,
        percent: result.percent,
        date: now,
        examTitle: exam.title,
        code: attemptId.slice(2, 10).toUpperCase()
      }
    : null;

  const next = {
    ...record,
    submittedAt: now,
    answers,
    correct: result.correct,
    total: result.total,
    percent: result.percent,
    passMark: result.passMark,
    passed: result.passed,
    review: result.review,
    serial,
    certificate,
    tabSwitches: Number(body.tabSwitches) || record.tabSwitches || 0,
    elapsedMinutes: Math.round(elapsedMs / 60000),
    autoSubmitted
  };

  try {
    await putJson(path, next, `submit ${record.examId} ${attemptId.slice(0, 8)}`, file.sha);
  } catch (e) {
    return json(res, 502, { ok: false, code: 'store', error: 'تعذر حفظ النتيجة. جرّب التسليم تاني.' });
  }

  return json(res, 200, { ok: true, result, certificate, autoSubmitted, elapsedMinutes: Math.round(elapsedMs / 60000) });
}
