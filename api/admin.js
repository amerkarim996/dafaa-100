import {
  json, readBody, checkAdmin, loadSettings, saveSettings, customExams,
  listRecords, publicRecord, validateExam, findExamById
} from './_lib.js';
import { getJson, putJson, deleteFile, isConfigured } from './_gh.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'method not allowed' });
  if (!isConfigured()) return json(res, 503, { ok: false, code: 'not_configured', error: 'السيرفر مش متظبط.' });
  if (!process.env.ADMIN_PASSWORD) {
    return json(res, 503, { ok: false, code: 'no_admin_password', error: 'كلمة سر الإدارة مش متظبطة على السيرفر.' });
  }

  const body = readBody(req);
  if (!checkAdmin(body.password)) {
    return json(res, 401, { ok: false, code: 'unauthorized', error: 'كلمة السر غلط.' });
  }

  const action = String(body.action || 'login');
  const payload = body.payload || {};

  try {
    if (action === 'login') {
      const [records, exams, settings] = await Promise.all([listRecords(), customExams(), loadSettings()]);
      return json(res, 200, {
        ok: true,
        attempts: records.map(publicRecord),
        exams,
        settings
      });
    }

    if (action === 'student') {
      const attemptId = String(payload.attemptId || '');
      if (!/^a_[a-f0-9]{24}$/.test(attemptId)) return json(res, 400, { ok: false, error: 'رقم جلسة غير صالح.' });
      const file = await getJson(`records/${attemptId}.json`);
      if (!file) return json(res, 404, { ok: false, error: 'الجلسة مش موجودة.' });
      const r = file.data;
      const exam = await findExamById(r.examId);
      const questions = exam
        ? exam.questions.map((q) => {
            const chosen = r.answers && Object.prototype.hasOwnProperty.call(r.answers, q.id) ? r.answers[q.id] : null;
            return {
              id: q.id, unit: q.unit || '', text: q.text, options: q.options,
              correct: q.answer, chosen, isCorrect: chosen === q.answer,
              explanation: q.explanation || ''
            };
          })
        : [];
      return json(res, 200, {
        ok: true,
        student: {
          ...publicRecord(r),
          answers: r.answers || {},
          correct: r.correct, total: r.total, passMark: r.passMark,
          certificate: r.certificate || null,
          startedAt: r.startedAt, submittedAt: r.submittedAt || null,
          tabSwitches: r.tabSwitches || 0,
          minutes: r.startedAt && r.submittedAt ? Math.round((new Date(r.submittedAt) - new Date(r.startedAt)) / 60000) : null
        },
        questions
      });
    }

    if (action === 'reset') {
      const attemptId = String(payload.attemptId || '');
      if (!/^a_[a-f0-9]{24}$/.test(attemptId)) return json(res, 400, { ok: false, error: 'رقم جلسة غير صالح.' });
      const path = `records/${attemptId}.json`;
      const file = await getJson(path);
      if (!file) return json(res, 404, { ok: false, error: 'الجلسة مش موجودة.' });
      await deleteFile(path, file.sha, `reset ${attemptId.slice(0, 8)}`);
      return json(res, 200, { ok: true, deleted: attemptId });
    }

    if (action === 'save-exam') {
      const exam = payload.exam;
      const v = validateExam(exam);
      if (!v.ok) return json(res, 400, { ok: false, code: 'invalid_exam', error: v.errors.join(' | '), errors: v.errors });
      const id = String(exam.id);
      const path = `exams/${id}.json`;
      const file = await getJson(path);
      await putJson(path, exam, `exam ${id} v${exam.version || 1}`, file ? file.sha : undefined);
      const exams = await customExams();
      return json(res, 200, { ok: true, exams });
    }

    if (action === 'delete-exam') {
      const id = String(payload.id || '');
      if (!/^[a-z0-9][a-z0-9-_]{1,40}$/i.test(id)) return json(res, 400, { ok: false, error: 'رقم امتحان غير صالح.' });
      const path = `exams/${id}.json`;
      const file = await getJson(path);
      if (file) await deleteFile(path, file.sha, `delete exam ${id}`);
      const exams = await customExams();
      return json(res, 200, { ok: true, exams });
    }

    if (action === 'settings') {
      const settings = await saveSettings(payload);
      return json(res, 200, { ok: true, settings });
    }

    return json(res, 400, { ok: false, error: 'action غير معروف.' });
  } catch (e) {
    return json(res, 502, { ok: false, code: 'store', error: 'فشل الوصول للمخزن: ' + String(e.message || e) });
  }
}
