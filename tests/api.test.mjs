// اختبار تكامل لواجهات السيرفر مع مخزن GitHub وهمي في الذاكرة
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

/* ---------- مخزن GitHub وهمي ---------- */
const store = new Map(); // path -> { content:string, sha:string }

function shaOf(s) { return crypto.createHash('sha1').update(s).digest('hex'); }

globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  const m = u.pathname.match(/^\/repos\/[^/]+\/[^/]+\/contents\/(.+)$/);
  if (!m) throw new Error('unexpected fetch ' + url);
  const path = decodeURIComponent(m[1]);
  const method = (init.method || 'GET').toUpperCase();
  const body = init.body ? JSON.parse(init.body) : null;

  if (method === 'GET') {
    const entry = store.get(path);
    if (!entry) {
      const prefix = path.endsWith('/') ? path : path + '/';
      const names = [...store.keys()].filter((k) => k.startsWith(prefix) && !k.slice(prefix.length).includes('/'));
      if (names.length) {
        return new Response(JSON.stringify(names.map((k) => ({ name: k.slice(prefix.length), type: 'file' }))), { status: 200 });
      }
      return new Response('{"message":"Not Found"}', { status: 404 });
    }
    if (entry.content === null) {
      // قائمة مجلد
      const prefix = path.endsWith('/') ? path : path + '/';
      const names = [...store.keys()].filter((k) => k.startsWith(prefix) && !k.slice(prefix.length).includes('/'));
      return new Response(JSON.stringify(names.map((k) => ({ name: k.slice(prefix.length), type: 'file' }))), { status: 200 });
    }
    return new Response(JSON.stringify({ content: Buffer.from(entry.content).toString('base64'), sha: entry.sha }), { status: 200 });
  }
  if (method === 'PUT') {
    const exists = store.get(path);
    if (exists && exists.content !== null && body.sha !== exists.sha) {
      return new Response('{"message":"sha wasn\'t supplied"}', { status: 422 });
    }
    const text = Buffer.from(body.content, 'base64').toString('utf8');
    store.set(path, { content: text, sha: shaOf(text + Math.random()) });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }
  if (method === 'DELETE') {
    const exists = store.get(path);
    if (!exists) return new Response('{"message":"Not Found"}', { status: 404 });
    store.delete(path);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }
  return new Response('{}', { status: 405 });
};

process.env.RECORDS_OWNER = 'test-owner';
process.env.RECORDS_REPO = 'test-records';
process.env.RECORDS_TOKEN = 'test-token';
process.env.ADMIN_PASSWORD = 'test-admin-pass';

const { default: register } = await import('../api/register.js');
const { default: submit } = await import('../api/submit.js');
const { default: admin } = await import('../api/admin.js');
const { default: health } = await import('../api/health.js');
const { default: examsApi } = await import('../api/exams.js');
const { BUILTIN_EXAMS } = await import('../data/exams/index.js');

function call(handler, method, body) {
  return new Promise((resolve) => {
    const req = { method, body };
    const res = {
      statusCode: 200, headers: {}, payload: null,
      status(c) { this.statusCode = c; return this; },
      setHeader(k, v) { this.headers[k] = v; return this; },
      end(p) { this.payload = p ? JSON.parse(p) : null; resolve({ status: this.statusCode, body: this.payload }); }
    };
    handler(req, res);
  });
}

const exam = BUILTIN_EXAMS[0];
const student = { name: 'أحمد محمد علي حسن', phone: '01012345678', examId: exam.id, track: 'علمي رياضة' };

test('health: السيرفر متظبط', async () => {
  const r = await call(health, 'GET');
  assert.equal(r.status, 200);
  assert.equal(r.body.configured, true);
});

test('register: أول دخول بينجح وبيرجع توكن', async () => {
  const r = await call(register, 'POST', student);
  assert.equal(r.status, 200);
  assert.match(r.body.attemptId, /^a_[a-f0-9]{24}$/);
  assert.ok(r.body.token.length > 20);
  assert.equal(r.body.exam.questionCount, exam.questions.length);
});

test('register: نفس الرقم تاني = 409 used (دخول مرة واحدة)', async () => {
  const r = await call(register, 'POST', student);
  assert.equal(r.status, 409);
  assert.equal(r.body.code, 'used');
});

test('register: رقم تاني بياخد جلسة منفصلة', async () => {
  const r = await call(register, 'POST', { ...student, name: 'منة الله سيد إبراهيم', phone: '01198765432' });
  assert.equal(r.status, 200);
  assert.match(r.body.attemptId, /^a_[a-f0-9]{24}$/);
});

test('register: بيانات ناقصة أو امتحان مش موجود بترجع خطأ واضح', async () => {
  const bad = await call(register, 'POST', { name: 'أحمد', phone: '010', examId: exam.id });
  assert.equal(bad.status, 400);
  const noExam = await call(register, 'POST', { name: 'سارة محمد أحمد علي', phone: '01011112222', examId: 'nope', track: 'أدبي' });
  assert.equal(noExam.status, 404);
});

test('submit: 10 صح من 12 = 83.3% وشهادة برقم وكود', async () => {
  const reg = await call(register, 'POST', { ...student, name: 'يوسف خالد محمد علي', phone: '01055556666' });
  const answers = {};
  exam.questions.forEach((q, i) => { if (i < 10) answers[q.id] = q.answer; });
  const r = await call(submit, 'POST', { attemptId: reg.body.attemptId, token: reg.body.token, answers });
  assert.equal(r.status, 200);
  assert.equal(r.body.result.correct, 10);
  assert.equal(r.body.result.percent, 83.3);
  assert.equal(r.body.result.passed, true);
  assert.match(r.body.certificate.serial, /^100-\d{8}-[A-F0-9]{6}$/);
  assert.ok(r.body.certificate.code);
  assert.equal(r.body.certificate.name, 'يوسف خالد محمد علي');
});

test('submit: 8 صح من 12 = 66.7% بدون شهادة', async () => {
  const reg = await call(register, 'POST', { ...student, name: 'مريم أشرف سمير علي', phone: '01077778888' });
  const answers = {};
  exam.questions.forEach((q, i) => { if (i < 8) answers[q.id] = q.answer; });
  const r = await call(submit, 'POST', { attemptId: reg.body.attemptId, token: reg.body.token, answers });
  assert.equal(r.body.result.percent, 66.7);
  assert.equal(r.body.result.passed, false);
  assert.equal(r.body.certificate, null);
});

test('submit: توكن غلط بيترفض', async () => {
  const reg = await call(register, 'POST', { ...student, name: 'كريم عادل فتحي علي', phone: '01099990000' });
  const r = await call(submit, 'POST', { attemptId: reg.body.attemptId, token: 'wrong', answers: {} });
  assert.equal(r.status, 403);
});

test('submit: التسليم التاني بيرجع نفس النتيجة من غير تصحيح جديد', async () => {
  const reg = await call(register, 'POST', { ...student, name: 'نور الدين أحمد علي', phone: '01033334444' });
  const answers = {}; exam.questions.forEach((q) => { answers[q.id] = q.answer; });
  const first = await call(submit, 'POST', { attemptId: reg.body.attemptId, token: reg.body.token, answers });
  const second = await call(submit, 'POST', { attemptId: reg.body.attemptId, token: reg.body.token, answers: {} });
  assert.equal(second.body.alreadySubmitted, true);
  assert.equal(second.body.result.percent, first.body.result.percent);
  assert.equal(second.body.certificate.serial, first.body.certificate.serial);
});

test('admin: كلمة سر غلط = 401', async () => {
  const r = await call(admin, 'POST', { password: 'nope', action: 'login' });
  assert.equal(r.status, 401);
});

test('admin: تسجيل الدخول بيرجع الطلاب والامتحانات والإعدادات', async () => {
  const r = await call(admin, 'POST', { password: 'test-admin-pass', action: 'login' });
  assert.equal(r.status, 200);
  assert.ok(r.body.attempts.length >= 5);
  assert.ok(r.body.attempts.some((a) => a.percent === 83.3));
  assert.equal(r.body.settings.passMark, 75);
  assert.ok(Array.isArray(r.body.exams));
});

test('admin: رفع امتحان جديد بيظهر في قائمة الامتحانات', async () => {
  const newExam = {
    id: 'arabic-1', title: 'العربي — نحو وبلاغة', subject: 'عربي', stage: 'الثانوية العامة',
    durationMinutes: 15, passMark: 75,
    questions: [{ id: 'ar1', unit: 'النحو', text: 'إعراب كلمة الطالب في الجملة؟', options: ['مبتدأ', 'خبر', 'فاعل', 'مفعول'], answer: 0, explanation: 'الطالب مبتدأ مرفوع.' }]
  };
  const r = await call(admin, 'POST', { password: 'test-admin-pass', action: 'save-exam', payload: { exam: newExam } });
  assert.equal(r.status, 200);
  assert.ok(r.body.exams.some((e) => e.id === 'arabic-1'));
  const list = await call(examsApi, 'GET');
  assert.ok(list.body.exams.some((e) => e.id === 'arabic-1'));
  // الامتحان المرفوع بيتصحح برضه
  const reg = await call(register, 'POST', { name: 'هدى سامي محمد علي', phone: '01012121212', examId: 'arabic-1', track: 'أدبي' });
  assert.equal(reg.status, 200);
  const sub = await call(submit, 'POST', { attemptId: reg.body.attemptId, token: reg.body.token, answers: { ar1: 0 } });
  assert.equal(sub.body.result.percent, 100);
  assert.equal(sub.body.result.passed, true);
});

test('admin: رفع امتحان بايظ بيترفض بأخطاء مفصلة', async () => {
  const r = await call(admin, 'POST', {
    password: 'test-admin-pass', action: 'save-exam',
    payload: { exam: { id: 'bad exam!', title: 'x', durationMinutes: 0, questions: [{ id: 'q1', text: 'hi', options: ['a'], answer: 7 }] } }
  });
  assert.equal(r.status, 400);
  assert.ok(r.body.errors.length >= 3);
});

test('admin: مسح دخول طالب بيرجعله حق الدخول', async () => {
  const reg = await call(register, 'POST', { name: 'سلمى ماهر أحمد علي', phone: '01065656565', examId: exam.id, track: 'علمي علوم' });
  const blocked = await call(register, 'POST', { name: 'سلمى ماهر أحمد علي', phone: '01065656565', examId: exam.id, track: 'علمي علوم' });
  assert.equal(blocked.status, 409);
  const reset = await call(admin, 'POST', { password: 'test-admin-pass', action: 'reset', payload: { attemptId: reg.body.attemptId } });
  assert.equal(reset.status, 200);
  const again = await call(register, 'POST', { name: 'سلمى ماهر أحمد علي', phone: '01065656565', examId: exam.id, track: 'علمي علوم' });
  assert.equal(again.status, 200);
});

test('admin: قفل التسجيل بيمنع الدخول برسالة closed', async () => {
  const s = await call(admin, 'POST', { password: 'test-admin-pass', action: 'settings', payload: { open: false } });
  assert.equal(s.status, 200);
  const r = await call(register, 'POST', { name: 'طارق حسن علي محمد', phone: '01078787878', examId: exam.id, track: 'علمي رياضة' });
  assert.equal(r.status, 403);
  assert.equal(r.body.code, 'closed');
  await call(admin, 'POST', { password: 'test-admin-pass', action: 'settings', payload: { open: true } });
});
