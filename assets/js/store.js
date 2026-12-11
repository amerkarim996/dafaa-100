// طبقة التخزين: سيرفر (Vercel API) لو متاح، وإلا محلي على المتصفح.
import { gradeExam, normalizePhone, normalizeName } from './grade.js';

const LS_RECORDS = 'da100.records.v1';
const LS_EXAMS = 'da100.customexams.v1';
const LS_SETTINGS = 'da100.settings.v1';

function lsGet(key, fallback) {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
}
function lsSet(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }

async function postJson(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok || data.ok === false) {
    const err = new Error(data.error || `فشل الاتصال بالسيرفر (${res.status})`);
    err.code = data.code || 'http_' + res.status;
    throw err;
  }
  return data;
}

export const Store = {
  mode: 'local',
  info: null,

  async detect() {
    try {
      const res = await fetch('api/health', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok && data.configured !== false) { this.mode = 'server'; this.info = data; return data; }
      }
    } catch {}
    this.mode = 'local';
    this.info = { ok: true, mode: 'local' };
    return this.info;
  },

  async customExams() {
    if (this.mode === 'server') {
      try {
        const res = await fetch('api/exams', { cache: 'no-store' });
        if (res.ok) { const d = await res.json(); return d.exams || []; }
      } catch {}
      return [];
    }
    return lsGet(LS_EXAMS, []);
  },

  settings() {
    return lsGet(LS_SETTINGS, { open: true, passMark: 75, entryPolicy: 'once' });
  },

  async stats() {
    if (this.mode === 'server') {
      try {
        const res = await fetch('api/health', { cache: 'no-store' });
        if (res.ok) { const d = await res.json(); return d.stats || {}; }
      } catch {}
      return {};
    }
    const records = lsGet(LS_RECORDS, []);
    return { students: records.length, submitted: records.filter((r) => r.submittedAt).length, passed: records.filter((r) => r.passed).length };
  },

  async register({ name, phone, examId }) {
    if (this.mode === 'server') {
      return postJson('api/register', { name, phone, examId });
    }
    // ---- وضع محلي ----
    const records = lsGet(LS_RECORDS, []);
    const p = normalizePhone(phone);
    const n = normalizeName(name);
    const settings = this.settings();
    if (settings.open === false) { const e = new Error('التسجيل مغلق حاليًا.'); e.code = 'closed'; throw e; }
    const key = settings.entryPolicy === 'per-exam' ? `${p}|${examId}` : p;
    if (records.some((r) => (settings.entryPolicy === 'per-exam' ? `${r.phone}|${r.examId}` : r.phone) === key)) {
      const e = new Error('الدخول مرة واحدة بس: الرقم ده استخدم قبل كده ومش مسموح يدخل تاني.');
      e.code = 'used';
      throw e;
    }
    const rec = {
      attemptId: 'loc_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36),
      token: Math.random().toString(36).slice(2),
      name: n, phone: p, examId, startedAt: new Date().toISOString(), submittedAt: null
    };
    records.push(rec);
    lsSet(LS_RECORDS, records);
    return { ok: true, attemptId: rec.attemptId, token: rec.token, startedAt: rec.startedAt };
  },

  async submit({ attemptId, token, answers, tabSwitches, exam }) {
    if (this.mode === 'server') {
      return postJson('api/submit', { attemptId, token, answers, tabSwitches });
    }
    const records = lsGet(LS_RECORDS, []);
    const rec = records.find((r) => r.attemptId === attemptId);
    if (!rec) { const e = new Error('مفيش جلسة امتحان محفوظة على الجهاز.'); e.code = 'not_found'; throw e; }
    if (rec.submittedAt) return { ok: true, result: rec.result, certificate: rec.certificate };
    const result = gradeExam(exam, answers);
    const serial = '100-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const certificate = result.passed ? { serial, name: rec.name, percent: result.percent, date: new Date().toISOString(), examTitle: exam.title } : null;
    Object.assign(rec, { submittedAt: new Date().toISOString(), answers, result, certificate, passed: result.passed, percent: result.percent, tabSwitches: tabSwitches || 0 });
    lsSet(LS_RECORDS, records);
    return { ok: true, result, certificate };
  },

  async admin(password, action, payload) {
    if (this.mode !== 'server') {
      const e = new Error('لوحة الإدارة بتشتغل على نسخة Vercel اللي فيها سيرفر.');
      e.code = 'local_mode';
      throw e;
    }
    return postJson('api/admin', { password, action, payload });
  }
};
