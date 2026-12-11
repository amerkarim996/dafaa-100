// منطق التصحيح المشترك بين المتصفح والسيرفر (بدون أي اعتماد على DOM)
export function isEssay(q) {
  return Boolean(q && (q.type === 'essay' || q.answer == null));
}

const AR = '٠١٢٣٤٥٦٧٨٩';
const FA = '۰۱۲۳۴۵۶۷۸۹';

export function normalizeAnswer(input) {
  let s = String(input == null ? '' : input).trim();
  s = s.replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)));
  s = s.replace(/[۰-۹]/g, (d) => String(FA.indexOf(d)));
  s = s.replace(/[−–—]/g, '-').replace(/[٫،]/g, '.').replace(/,/g, '.');
  s = s.replace(/\s+/g, '');
  s = s.replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
  s = s.replace(/[()\[\]{}]/g, '');
  s = s.replace(/^(الناتج|الاجابه|الجواب|النتيجه)[:=]?/, '');
  return s.toLowerCase();
}

export function parseNumeric(input) {
  let n = normalizeAnswer(input);
  if (!n) return null;
  let both = false;
  if (n.startsWith('±')) { both = true; n = n.slice(1); }
  else if (n.startsWith('+-')) { both = true; n = n.slice(2); }
  const m = n.match(/^([+-]?)(\d+(?:\.\d+)?|\.\d+)(?:\/(\d+(?:\.\d+)?|\.\d+))?$/);
  if (!m) return null;
  const sign = m[1] === '-' ? -1 : 1;
  const num = parseFloat(m[2]);
  const den = m[3] ? parseFloat(m[3]) : 1;
  if (!den) return null;
  return both ? { both: true, value: sign * num / den } : sign * num / den;
}

export function answerMatches(given, q) {
  if (given == null || String(given).trim() === '') return false;
  const accepted = [q.modelAnswer, ...(q.accepted || [])].filter((a) => a != null && String(a).trim() !== '');
  if (!accepted.length) return false;
  const g = parseNumeric(given);
  const gIsNum = typeof g === 'number';
  for (const a of accepted) {
    const target = parseNumeric(a);
    const tIsNum = typeof target === 'number';
    if (gIsNum && tIsNum) {
      if (Math.abs(g - target) <= 1e-9 * Math.max(1, Math.abs(target))) return true;
      continue;
    }
    if (g && g.both && tIsNum) {
      if (Math.abs(Math.abs(g.value) - Math.abs(target)) <= 1e-9 * Math.max(1, Math.abs(target))) return true;
      continue;
    }
    if (target && target.both && gIsNum) {
      if (Math.abs(Math.abs(g) - Math.abs(target.value)) <= 1e-9 * Math.max(1, Math.abs(target.value))) return true;
      continue;
    }
    if (normalizeAnswer(given) === normalizeAnswer(a)) return true;
  }
  return false;
}

export function gradeExam(exam, answers) {
  const qs = exam.questions || [];
  const review = qs.map((q, i) => {
    const chosen = Object.prototype.hasOwnProperty.call(answers || {}, q.id) ? answers[q.id] : null;
    if (isEssay(q)) {
      return { id: q.id, index: i, chosen, correct: q.modelAnswer || '', isCorrect: answerMatches(chosen, q), essay: true, unit: q.unit || '' };
    }
    return { id: q.id, index: i, chosen, correct: q.answer, isCorrect: chosen === q.answer, essay: false, unit: q.unit || '' };
  });
  const scored = review;
  const correct = scored.filter((r) => r.isCorrect).length;
  const total = scored.length || 1;
  const exact = (correct / total) * 100;
  const passMark = Number(exam.passMark || 75);
  return {
    correct,
    total: scored.length,
    essayCount: review.filter((r) => r.essay).length,
    percent: Math.round(exact * 10) / 10,
    passMark,
    passed: exact >= passMark,
    review
  };
}

export function normalizePhone(p) {
  const digits = String(p || '').replace(/\D/g, '');
  if (digits.startsWith('20')) return '0' + digits.slice(2);
  return digits;
}

export function normalizeName(n) {
  return String(n || '').replace(/\s+/g, ' ').trim();
}

export function validateStudent({ name, phone }) {
  const n = normalizeName(name);
  const p = normalizePhone(phone);
  if (n.length < 6) return { ok: false, error: 'اكتب الاسم بالكامل (٦ حروف على الأقل).' };
  if (!/^[A-Za-z\u0600-\u06FF\u0750-\u077F' -]+$/.test(n)) return { ok: false, error: 'الاسم لازم يكون حروف بس.' };
  if (!/^01[0-9]{9}$/.test(p)) return { ok: false, error: 'رقم الموبايل لازم يكون ١١ رقم ويبدأ بـ 01.' };
  return { ok: true, name: n, phone: p };
}

export function validateExam(exam) {
  const errors = [];
  if (!exam || typeof exam !== 'object') return { ok: false, errors: ['الملف مش كائن JSON صالح.'] };
  if (!/^[a-z0-9][a-z0-9-_]{1,40}$/i.test(String(exam.id || ''))) errors.push('id لازم يكون حروف/أرقام إنجليزي بدون مسافات (2–41 حرف).');
  if (!exam.title || String(exam.title).trim().length < 3) errors.push('title مطلوب.');
  if (!Array.isArray(exam.questions) || exam.questions.length < 1) errors.push('questions لازم تكون مصفوفة فيها سؤال واحد على الأقل.');
  const ids = new Set();
  (exam.questions || []).forEach((q, i) => {
    const tag = `سؤال ${i + 1}`;
    if (!q || typeof q !== 'object') return errors.push(`${tag}: غير صالح.`);
    if (!q.id) errors.push(`${tag}: id مطلوب.`);
    else if (ids.has(q.id)) errors.push(`${tag}: id مكرر (${q.id}).`);
    else ids.add(q.id);
    if (!q.text || String(q.text).trim().length < 5) errors.push(`${tag}: نص السؤال مطلوب.`);
    if (!Array.isArray(q.options) || q.options.length !== 4) errors.push(`${tag}: لازم ٤ اختيارات بالظبط.`);
    if (typeof q.answer !== 'number' || !Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) errors.push(`${tag}: answer لازم يكون رقم من 0 لـ 3 (فهرس الاختيار الصح).`);
    if (!q.explanation || String(q.explanation).trim().length < 10) errors.push(`${tag}: explanation (الشرح) مطلوب.`);
  });
  const pm = Number(exam.passMark || 75);
  if (!(pm > 0 && pm <= 100)) errors.push('passMark لازم يكون بين 1 و100.');
  const dur = Number(exam.durationMinutes || 0);
  if (!(dur >= 1 && dur <= 240)) errors.push('durationMinutes لازم يكون بين 1 و240 دقيقة.');
  return { ok: errors.length === 0, errors };
}

export function fmtDate(iso) {
  const d = iso ? new Date(iso) : new Date();
  const pad = (x) => String(x).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} - ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
