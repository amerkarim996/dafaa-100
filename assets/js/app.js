import { BUILTIN_EXAMS, allExams, findExam, examSummary } from '../../data/exams/index.js';
import { Store } from './store.js';
import { gradeExam, fmtDate, validateStudent, validateExam } from './grade.js';
import { initParticles, confetti, Sound, toast } from './effects.js';
import { renderCertificate, downloadCanvas } from './cert.js';
import { certificatePdfBlob, downloadPdf } from './pdf.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SESSION_KEY = 'da100.session.v1';

const state = {
  exams: BUILTIN_EXAMS.slice(),
  custom: [],
  session: null,
  exam: null,
  answers: {},
  flags: new Set(),
  idx: 0,
  deadline: 0,
  timerId: null,
  result: null,
  certificate: null,
  adminPass: null,
  attempts: [],
  settings: { open: true, passMark: 75 },
  tabSwitches: 0,
  autoCertShown: false
};

/* ================= boot ================= */
document.addEventListener('DOMContentLoaded', async () => {
  initParticles($('#fx-particles'));
  const muted = Sound.muted;
  const btn = $('#sound-toggle');
  if (btn) {
    btn.classList.toggle('off', muted);
    btn.textContent = muted ? '🔇' : '🔊';
    btn.addEventListener('click', () => {
      const m = Sound.toggle();
      btn.classList.toggle('off', m);
      btn.textContent = m ? '🔇' : '🔊';
      toast(m ? 'المؤثرات الصوتية اتقفلت' : 'المؤثرات الصوتية شغالة');
    });
  }

  await Store.detect();
  const info = Store.info || {};
  $('#foot-mode').textContent = Store.mode === 'server' ? 'متصل بالسيرفر ✓' : 'نسخة محلية (بدون سيرفر)';
  if (info.stats) applyStats(info.stats);

  state.custom = await Store.customExams();
  state.exams = allExams(state.custom);
  renderExamCards();
  updateHomeStats();

  bindForms();
  bindExamControls();
  bindAdmin();
  bindVerify();
  bindCert();

  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', onVisibility);
  await route();
});

function applyStats(stats) {
  if (stats.students != null) $('#stat-students').textContent = stats.students;
}

function updateHomeStats() {
  const exams = state.exams;
  $('#stat-exams').textContent = exams.length;
  $('#stat-questions').textContent = exams.reduce((a, e) => a + (e.questions ? e.questions.length : 0), 0);
  $('#stat-pass').textContent = '75%';
}

/* ================= routing ================= */
function show(id) {
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === id));
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

async function route() {
  const hash = (location.hash || '#/').replace(/^#/, '');
  const [path, arg] = hash.split('/').filter(Boolean).length ? [hash.split('/')[1] || '', hash.split('/')[2]] : ['', undefined];
  $$('.topnav a').forEach((a) => a.classList.remove('active'));

  if (!path) {
    $('#view-home').classList.add('active');
    show('view-home');
    markNav('home');
    await refreshHome();
    return;
  }
  switch (path) {
    case 'exams':
      show('view-exams');
      markNav('exams');
      renderExamCards(true);
      break;
    case 'how':
      show('view-home');
      markNav('home');
      setTimeout(() => $('#how')?.scrollIntoView({ behavior: 'smooth' }), 60);
      break;
    case 'entry':
      openEntry(arg);
      break;
    case 'exam':
      if (!state.session) { location.hash = '#/exams'; return; }
      show('view-exam');
      renderQuestion();
      break;
    case 'result':
      if (!state.result) { location.hash = '#/'; return; }
      show('view-result');
      renderResult();
      break;
    case 'cert':
      if (!state.certificate) { location.hash = '#/'; return; }
      show('view-cert');
      drawCertificate();
      break;
    case 'verify':
      show('view-verify');
      break;
    case 'admin':
      show('view-admin');
      markNav('admin');
      break;
    default:
      show('view-404');
  }
}
function markNav(key) { $(`.topnav a[data-nav="${key}"]`)?.classList.add('active'); }

async function refreshHome() {
  try {
    const stats = await Store.stats();
    applyStats(stats || {});
  } catch {}
}

/* ================= exam cards ================= */
function renderExamCards(onExamsPage = false) {
  const html = state.exams.map((e) => {
    const s = examSummary(e);
    return `<article class="card">
      <h3>${esc(s.title)}</h3>
      <p class="sub">${esc(s.description || '')}</p>
      <div class="meta">
        <span class="pill">${s.questionCount} سؤال</span>
        <span class="pill teal">${s.durationMinutes} دقيقة</span>
        <span class="pill gold">شهادة عند ${s.passMark}%</span>
      </div>
      <a class="go" href="#/entry/${encodeURIComponent(s.id)}">ابدأ ←</a>
    </article>`;
  }).join('');
  const target = onExamsPage ? $('#exams-grid') : $('#home-exams');
  if (target) target.innerHTML = html || '<p class="hint">مفيش امتحانات متاحة حاليًا.</p>';
}

/* ================= entry ================= */
function openEntry(examId) {
  const exam = findExam(examId, state.custom);
  if (!exam) { location.hash = '#/exams'; return; }
  state.pendingExam = exam;
  $('#entry-exam-chip').innerHTML = `<b>${esc(exam.title)}</b> · ${exam.questions.length} سؤال · ${exam.durationMinutes} دقيقة`;
  $('#entry-err').textContent = '';
  show('view-entry');
}

function bindForms() {
  $('#entry-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const exam = state.pendingExam;
    if (!exam) { location.hash = '#/exams'; return; }
    const name = $('#entry-name').value;
    const phone = $('#entry-phone').value;
    const v = validateStudent({ name, phone });
    if (!v.ok) { $('#entry-err').textContent = v.error; Sound.wrong(); return; }
    const btn = $('#entry-submit');
    btn.disabled = true; btn.textContent = 'جاري التسجيل…';
    $('#entry-err').textContent = '';
    try {
      const res = await Store.register({ name: v.name, phone: v.phone, examId: exam.id });
      beginSession({ ...res, exam, name: v.name, phone: v.phone });
      Sound.correct();
      location.hash = '#/exam';
    } catch (err) {
      Sound.wrong();
      $('#entry-err').textContent = err.code === 'used'
        ? 'الرقم ده دخل قبل كده — الدخول مرة واحدة بس لكل طالب. لو ده خطأ كلم الإدارة.'
        : err.message || 'حصل خطأ في التسجيل، جرب تاني.';
    } finally {
      btn.disabled = false; btn.textContent = 'ابدأ الامتحان';
    }
  });

  $('#admin-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const pass = $('#admin-pass').value;
    $('#admin-err').textContent = '';
    try {
      const data = await Store.admin(pass, 'login');
      state.adminPass = pass;
      state.attempts = data.attempts || [];
      state.settings = data.settings || state.settings;
      state.custom = data.exams || state.custom;
      state.exams = allExams(state.custom);
      $('#admin-login').hidden = true;
      $('#admin-panel').hidden = false;
      renderAdmin();
      Sound.correct();
    } catch (err) {
      Sound.wrong();
      $('#admin-err').textContent = err.code === 'local_mode' ? err.message : 'كلمة السر غلط أو السيرفر مش متاح.';
    }
  });
}

function beginSession({ attemptId, token, exam, name, phone, startedAt, deadline }) {
  state.exam = exam;
  state.answers = {};
  state.flags = new Set();
  state.idx = 0;
  state.tabSwitches = 0;
  state.result = null;
  state.certificate = null;
  state.autoCertShown = false;
  const startMs = startedAt ? new Date(startedAt).getTime() : Date.now();
  state.deadline = deadline ? new Date(deadline).getTime() : startMs + exam.durationMinutes * 60 * 1000;
  state.session = { attemptId, token, examId: exam.id, name, phone, startedAt: startedAt || new Date().toISOString() };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(state.session));
  persistAnswers();
}

function persistAnswers() {
  if (!state.session) return;
  try {
    localStorage.setItem('da100.progress.' + state.session.attemptId, JSON.stringify({
      answers: state.answers, flags: [...state.flags], idx: state.idx, tabSwitches: state.tabSwitches
    }));
  } catch {}
}
function restoreAnswers() {
  if (!state.session) return;
  try {
    const raw = localStorage.getItem('da100.progress.' + state.session.attemptId);
    if (!raw) return;
    const d = JSON.parse(raw);
    state.answers = d.answers || {};
    state.flags = new Set(d.flags || []);
    state.idx = Math.min(d.idx || 0, (state.exam?.questions.length || 1) - 1);
    state.tabSwitches = d.tabSwitches || 0;
  } catch {}
}

/* ================= exam engine ================= */
function bindExamControls() {
  $('#btn-prev').addEventListener('click', () => move(-1));
  $('#btn-next').addEventListener('click', () => move(1));
  $('#btn-flag').addEventListener('click', () => {
    const q = currentQ();
    if (!q) return;
    if (state.flags.has(q.id)) state.flags.delete(q.id); else state.flags.add(q.id);
    Sound.click();
    persistAnswers();
    renderQuestion();
  });
  $('#btn-submit').addEventListener('click', () => {
    const total = state.exam.questions.length;
    const answered = Object.keys(state.answers).length;
    const msg = answered < total
      ? `فاضل ${total - answered} سؤال مش محلول. متأكد إنك عايز تسلّم؟ مش هتقدر تعدّل بعد التسليم.`
      : 'متأكد إنك عايز تسلّم الامتحان؟ مش هتقدر تعدّل بعد التسليم.';
    if (confirm(msg)) doSubmit();
  });
}

function vibrate(pattern) {
  try { if (navigator.vibrate) navigator.vibrate(pattern); } catch {}
}

function showGrading() {
  const el = $('#grading-overlay');
  if (!el) return;
  el.classList.add('on');
  const label = $('#grading-percent');
  let p = 0;
  const iv = setInterval(() => {
    p = Math.min(99, p + Math.max(1, Math.round(Math.random() * 9)));
    if (label) label.textContent = p + '%';
    if (p >= 99) clearInterval(iv);
  }, 90);
  el.dataset.timer = String(iv);
}
function hideGrading() {
  const el = $('#grading-overlay');
  if (!el) return;
  clearInterval(Number(el.dataset.timer));
  el.classList.remove('on');
  const label = $('#grading-percent');
  if (label) label.textContent = '0%';
}

function currentQ() {
  return state.exam ? state.exam.questions[state.idx] : null;
}
function move(step) {
  if (!state.exam) return;
  const next = state.idx + step;
  if (next < 0 || next >= state.exam.questions.length) return;
  state.idx = next;
  Sound.click();
  persistAnswers();
  renderQuestion();
}

function renderQuestion() {
  const exam = state.exam;
  if (!exam) return;
  const q = exam.questions[state.idx];
  const total = exam.questions.length;
  $('#exam-title').textContent = exam.title;
  $('#exam-sub').textContent = `${state.session.name} · ${state.session.phone} · ${exam.subject || ''}`;
  $('#qnum').textContent = `سؤال ${state.idx + 1} من ${total}`;
  $('#qtag').textContent = q.unit || q.difficulty || '';
  $('#qtext').textContent = q.text;
  const chosen = state.answers[q.id];
  if (q.type === 'essay' || q.answer == null) {
    $('#qoptions').innerHTML = `<label class="essay-box">اكتب الناتج النهائي هنا
      <textarea id="essay-input" rows="3" placeholder="الناتج…">${esc(typeof chosen === 'string' ? chosen : '')}</textarea>
    </label>`;
    const ta = $('#essay-input');
    if (ta) ta.addEventListener('input', () => {
      state.answers[q.id] = ta.value;
      persistAnswers();
      const answered = Object.keys(state.answers).filter((k) => String(state.answers[k] || '').trim() !== '').length;
      $('#exam-progress').style.width = (answered / exam.questions.length) * 100 + '%';
    });
    renderMap();
    return;
  }
  $('#qoptions').innerHTML = q.options.map((opt, i) =>
    `<button class="opt ${chosen === i ? 'sel' : ''}" data-i="${i}" type="button">
       <span class="k">${['أ', 'ب', 'ج', 'د'][i]}</span><span>${esc(opt)}</span>
     </button>`).join('');
  $$('#qoptions .opt').forEach((b) => b.addEventListener('click', () => {
    state.answers[q.id] = Number(b.dataset.i);
    Sound.select();
    persistAnswers();
    renderQuestion();
  }));
  const card = $('#qcard');
  if (card) { card.classList.remove('enter'); void card.offsetWidth; card.classList.add('enter'); }
  $('#btn-prev').disabled = state.idx === 0;
  $('#btn-next').disabled = state.idx === total - 1;
  $('#btn-flag').textContent = state.flags.has(q.id) ? 'شيل العلامة' : 'علّم للمراجعة';
  const answered = Object.keys(state.answers).length;
  $('#exam-progress').style.width = (answered / total) * 100 + '%';
  $('#exam-hint').textContent = `${answered} من ${total} محلول · ${state.tabSwitches ? 'مرات الخروج من الصفحة: ' + state.tabSwitches : ''}`;
  renderMap();
  startTimer();
}

function renderMap() {
  const exam = state.exam;
  if (!exam) return;
  const answered = (id) => {
    const v = state.answers[id];
    return v != null && String(v).trim() !== '';
  };
  $('#qmap').innerHTML = exam.questions.map((qq, i) => {
    const cls = ['qbtn'];
    if (answered(qq.id)) cls.push('done');
    if (state.flags.has(qq.id)) cls.push('flag');
    if (i === state.idx) cls.push('cur');
    return `<button class="${cls.join(' ')}" data-i="${i}" type="button">${i + 1}</button>`;
  }).join('');
  $$('#qmap .qbtn').forEach((b) => b.addEventListener('click', () => {
    state.idx = Number(b.dataset.i);
    Sound.click();
    persistAnswers();
    renderQuestion();
  }));
  const total = exam.questions.length;
  const done = exam.questions.filter((qq) => answered(qq.id)).length;
  $('#exam-progress').style.width = (done / total) * 100 + '%';
  $('#exam-hint').textContent = `${done} من ${total} محلول${state.tabSwitches ? ' · مرات الخروج من الصفحة: ' + state.tabSwitches : ''}`;
}

function startTimer() {
  clearInterval(state.timerId);
  const tick = () => {
    const left = Math.max(0, state.deadline - Date.now());
    const totalMs = state.exam.durationMinutes * 60 * 1000;
    const mins = Math.floor(left / 60000);
    const secs = Math.floor((left % 60000) / 1000);
    $('#timer-text').textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const frac = Math.max(0, Math.min(1, left / totalMs));
    const ring = $('#timer-ring');
    ring.style.background = `conic-gradient(${left < 60000 ? 'var(--rose)' : 'var(--gold)'} ${frac * 360}deg, rgba(255,255,255,.1) 0deg)`;
    ring.classList.toggle('warn', left < 60000);
    if (left <= 10000 && left > 0) Sound.tick();
    if (left <= 0) {
      clearInterval(state.timerId);
      toast('انتهى الوقت — بيتم تسليم الامتحان تلقائيًا');
      doSubmit(true);
    }
  };
  tick();
  state.timerId = setInterval(tick, 1000);
}

async function doSubmit(auto = false) {
  if (!state.session || state.submitting) return;
  state.submitting = true;
  clearInterval(state.timerId);
  $('#btn-submit').disabled = true;
  $('#btn-submit').textContent = 'جاري التصحيح…';
  showGrading();
  vibrate([18, 40, 18]);
  try {
    const res = await Store.submit({
      attemptId: state.session.attemptId,
      token: state.session.token,
      answers: state.answers,
      tabSwitches: state.tabSwitches,
      exam: state.exam
    });
    state.result = res.result;
    state.certificate = res.certificate || null;
    sessionStorage.removeItem(SESSION_KEY);
    const certKey = 'da100.cert.' + state.session.attemptId;
    if (state.certificate) {
      state.certificate.examTitle = state.certificate.examTitle || state.exam.title;
      state.certificate.code = String(state.certificate.code || state.session.attemptId).replace(/[^A-Za-z0-9]/g, '').slice(-8).toUpperCase();
      try { localStorage.setItem(certKey, JSON.stringify(state.certificate)); } catch {}
    }
    state.session = null;
    hideGrading();
    location.hash = '#/result';
    if (!auto) Sound.correct();
  } catch (err) {
    hideGrading();
    toast(err.message || 'فشل التسليم — جرب تاني');
    state.submitting = false;
    $('#btn-submit').disabled = false;
    $('#btn-submit').textContent = 'تسليم الامتحان';
  }
}

function onVisibility() {
  if (document.hidden && state.session && !state.submitting && $('#view-exam').classList.contains('active')) {
    state.tabSwitches += 1;
    persistAnswers();
    toast('خرجت من صفحة الامتحان — ده بيتسجل في تقرير الإدارة');
  }
}

/* ================= result ================= */
function renderResult() {
  const r = state.result;
  if (!r) return;
  const pct = r.percent;
  $('#score-percent').textContent = '0%';
  $('#score-frac').textContent = `\u2066${r.correct} / ${r.total}\u2069`;
  const ring = $('#score-ring-fg');
  const circumference = 2 * Math.PI * 52;
  ring.style.stroke = r.passed ? 'var(--ok)' : 'var(--rose)';
  ring.style.strokeDasharray = String(circumference);
  ring.style.strokeDashoffset = String(circumference);
  requestAnimationFrame(() => { ring.style.strokeDashoffset = String(circumference * (1 - pct / 100)); });
  let cur = 0;
  const step = Math.max(1, Math.ceil(pct / 40));
  const iv = setInterval(() => {
    cur = Math.min(pct, cur + step);
    $('#score-percent').textContent = cur.toFixed(1).replace(/\.0$/, '') + '%';
    if (cur >= pct) clearInterval(iv);
  }, 30);

  $('#result-title').textContent = r.passed ? 'مبروك! عدّيت حد الشهادة' : 'محاولة كويسة، بس النسبة أقل من الحد';
  $('#result-msg').textContent = r.passed
    ? `نسبتك ${pct}% وده فوق حد الشهادة (${r.passMark}%). شهادة التقدير باسمك اتولدت تلقائيًا.`
    : `نسبتك ${pct}% وحد شهادة التقدير ${r.passMark}%. الإجابات والشرح تحت، وذاكر النقاط دي قبل المحاولة الجاية.`;
  $('#btn-cert').style.display = r.passed ? 'inline-flex' : 'none';
  $('#cert-note').textContent = r.passed ? 'الشهادة جاهزة باسمك — تقدر تنزّلها PNG أو تطبعها PDF.' : 'الشهادة بتطلع تلقائي لما توصل للحد.';
  renderReview();

  if (r.passed) {
    vibrate([30, 60, 30, 60, 90]);
    confetti($('#fx-confetti'), { duration: 3000 });
    Sound.fanfare();
    if (!state.autoCertShown) {
      state.autoCertShown = true;
      setTimeout(() => { if (state.certificate && location.hash === '#/result') location.hash = '#/cert'; }, 2200);
    }
  }
}

function renderReview() {
  const r = state.result;
  const exam = state.exam || findExam(state.result.examId, state.custom);
  const qs = exam ? exam.questions : [];
  const map = new Map(qs.map((q) => [q.id, q]));
  $('#review-list').innerHTML = r.review.map((item, i) => {
    const q = map.get(item.id) || {};
    const isEssay = item.essay || q.type === 'essay';
    const chosenTxt = isEssay
      ? (String(item.chosen || '').trim() || 'مفيش إجابة')
      : (item.chosen == null ? 'مفيش إجابة' : (q.options ? q.options[item.chosen] : '—'));
    const correctTxt = isEssay ? (q.modelAnswer || '') : (q.options ? q.options[item.correct] : '—');
    return `<div class="rev ${item.isCorrect ? 'ok' : 'no'}" style="animation-delay:${Math.min(i * 40, 600)}ms">
      <p class="rq">${i + 1}. ${esc(q.text || item.id)}</p>
      <p class="ra">إجابتك: <b>${esc(chosenTxt)}</b> ${item.isCorrect ? '✓' : '✗'}</p>
      ${item.isCorrect ? '' : `<p class="ra">الإجابة الصح: <b>${esc(correctTxt)}</b></p>`}
      <p class="re">${esc(q.explanation || q.steps || '')}</p>
    </div>`;
  }).join('');
}

/* ================= certificate ================= */
function bindCert() {
  $('#btn-cert').addEventListener('click', () => { location.hash = '#/cert'; });
  $('#btn-review').addEventListener('click', () => {
    $('#review-panel').hidden = false;
    $('#review-panel').scrollIntoView({ behavior: 'smooth' });
  });
  $('#btn-cert-download').addEventListener('click', () => {
    const c = state.certificate;
    if (!c) return;
    downloadCanvas($('#cert-canvas'), `شهادة-تقدير-${c.name.replace(/\s+/g, '-')}-${c.serial}.png`);
    toast('الشهادة جاهزة في التنزيلات');
  });
  $('#btn-cert-print').addEventListener('click', () => window.print());
}

function gradeLabel(percent) {
  if (percent >= 90) return 'ممتاز';
  if (percent >= 80) return 'جيد جدًا';
  if (percent >= 75) return 'جيد';
  return 'مقبول';
}

function arabicDate(iso) {
  try {
    const d = iso ? new Date(iso) : new Date();
    return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  } catch { return fmtDate(iso).split(' - ')[0]; }
}

async function drawCertificate() {
  const c = state.certificate;
  if (!c) return;
  const stage = $('.cert-stage');
  if (stage) { stage.classList.remove('reveal'); void stage.offsetWidth; stage.classList.add('reveal'); }
  setTimeout(() => confetti($('#fx-confetti'), { duration: 2200, power: 0.7 }), 250);
  $('#cert-sub').textContent = `باسم ${c.name} · نسبة ${c.percent}% · رقم ${c.serial}`;
  await renderCertificate($('#cert-canvas'), {
    ...c,
    grade: gradeLabel(Number(c.percent)),
    dateText: arabicDate(c.date)
  });
}

/* ================= verify ================= */
function bindVerify() {
  const form = $('#verify-form');
  if (!form) return;
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const serial = $('#verify-serial').value.trim().toUpperCase();
    const code = $('#verify-code').value.trim().toUpperCase();
    const out = $('#verify-result');
    out.innerHTML = '<p class="hint">بنتحقق…</p>';
    if (Store.mode !== 'server') {
      out.innerHTML = '<div class="notice notice-warn">التحقق بيشتغل على نسخة السيرفر (Vercel) — النسخة المحلية مفيهاش سجلات للتحقق.</div>';
      return;
    }
    try {
      const res = await fetch(`api/verify?serial=${encodeURIComponent(serial)}&code=${encodeURIComponent(code)}`, { cache: 'no-store' });
      const data = await res.json();
      if (!data.valid) {
        Sound.wrong();
        out.innerHTML = `<div class="notice notice-warn">الشهادة مش صحيحة: ${esc(data.error || '')}</div>`;
        return;
      }
      Sound.correct();
      const c = data.certificate;
      out.innerHTML = `<div class="notice" style="background:rgba(52,211,153,.12);border:1px solid rgba(52,211,153,.45);color:#d1fae5">
        شهادة صحيحة<br>
        <b>${esc(c.name)}</b> — نسبة <b>${esc(c.percent)}%</b> في ${esc(c.examTitle || '')}<br>
        <small>صادرة: ${esc(fmtDate(c.issuedAt))} · رقم: ${esc(c.serial)}</small><br>
        <a class="link" href="api/certificate?serial=${encodeURIComponent(c.serial)}&code=${encodeURIComponent(c.code || '')}" target="_blank" rel="noopener">عرض الشهادة الأصلية من السيرفر</a>
      </div>`;
    } catch {
      out.innerHTML = '<div class="notice notice-warn">تعذر الاتصال بالسيرفر.</div>';
    }
  });
}

/* ================= admin ================= */
function bindAdmin() {
  $('#admin-refresh').addEventListener('click', () => reloadAdmin());
  $('#admin-detail-close').addEventListener('click', () => { $('#admin-detail').hidden = true; });
  $('#admin-logout').addEventListener('click', () => {
    state.adminPass = null;
    $('#admin-panel').hidden = true;
    $('#admin-login').hidden = false;
    $('#admin-pass').value = '';
    toast('خرجت من لوحة الإدارة');
  });
  $('#admin-search').addEventListener('input', () => renderAdminTable());
  $('#admin-exam-upload').addEventListener('click', uploadExam);
  $('#admin-exam-template').addEventListener('click', downloadTemplate);
  $('#admin-save-settings').addEventListener('click', saveSettings);
}

async function openStudent(attemptId) {
  const panel = $('#admin-detail');
  const body = $('#admin-detail-body');
  panel.hidden = false;
  body.innerHTML = '<p class="hint">بنجيب بيانات الطالب…</p>';
  try {
    const data = await Store.admin(state.adminPass, 'student', { attemptId });
    const s = data.student;
    const qs = data.questions || [];
    $('#admin-detail-title').textContent = s.name;
    const cert = s.certificate || {};
    body.innerHTML = `
      <div class="kpis">
        <div class="kpi"><b>${esc(s.percent ?? '—')}%</b><span>النسبة</span></div>
        <div class="kpi"><b>${esc(s.correct ?? '—')} / ${esc(s.total ?? '—')}</b><span>الإجابات الصح</span></div>
        <div class="kpi"><b>${esc(s.minutes ?? '—')}</b><span>دقائق في الامتحان</span></div>
        <div class="kpi"><b>${esc(s.tabSwitches || 0)}</b><span>مرات الخروج من الصفحة</span></div>
      </div>
      <div class="table-wrap"><table>
        <tbody>
          <tr><th>الاسم</th><td>${esc(s.name)}</td></tr>
          <tr><th>الموبايل</th><td dir="ltr">${esc(s.phone)}</td></tr>
          <tr><th>الامتحان</th><td>${esc(s.examTitle || s.examId)}</td></tr>
          <tr><th>بدأ</th><td>${esc(fmtDate(s.startedAt))}</td></tr>
          <tr><th>سلّم</th><td>${s.submittedAt ? esc(fmtDate(s.submittedAt)) : 'لسه'}</td></tr>
          <tr><th>الشهادة</th><td>${cert.serial ? `${esc(cert.serial)} · كود ${esc(cert.code || '—')}` : 'مفيش'}</td></tr>
        </tbody>
      </table></div>
      <h3 class="panel-title" style="margin-top:1rem">كل الأسئلة والإجابات</h3>
      <div class="review-list">
        ${qs.map((q, i) => `<div class="rev ${q.isCorrect ? 'ok' : 'no'}">
          <p class="rq">${i + 1}. ${esc(q.text)}</p>
          <p class="ra">إجابته: <b>${q.chosen == null ? 'مفيش إجابة' : esc(q.options[q.chosen])}</b> ${q.isCorrect ? '✓' : '✗'}</p>
          ${q.isCorrect ? '' : `<p class="ra">الصح: <b>${esc(q.options[q.correct])}</b></p>`}
          <p class="re">${esc(q.explanation)}</p>
        </div>`).join('')}
      </div>`;
    panel.scrollIntoView({ behavior: 'smooth' });
  } catch (e) {
    body.innerHTML = '<p class="err">تعذر جلب بيانات الطالب.</p>';
  }
}

async function reloadAdmin() {
  if (!state.adminPass) return;
  try {
    const data = await Store.admin(state.adminPass, 'login');
    state.attempts = data.attempts || [];
    state.settings = data.settings || state.settings;
    state.custom = data.exams || state.custom;
    state.exams = allExams(state.custom);
    renderAdmin();
    toast('اتحدّثت البيانات');
  } catch { toast('فشل التحديث'); }
}

function renderAdmin() {
  const a = state.attempts;
  const submitted = a.filter((x) => x.submittedAt);
  const passed = a.filter((x) => x.passed);
  const avg = submitted.length ? (submitted.reduce((s, x) => s + (x.percent || 0), 0) / submitted.length).toFixed(1) : '0';
  $('#admin-kpis').innerHTML = `
    <div class="kpi"><b>${a.length}</b><span>دخلوا المنصة</span></div>
    <div class="kpi"><b>${submitted.length}</b><span>سلّموا الامتحان</span></div>
    <div class="kpi"><b>${passed.length}</b><span>وصلوا للشهادة</span></div>
    <div class="kpi"><b>${avg}%</b><span>متوسط النسب</span></div>
    <div class="kpi"><b>${a.filter((x) => !x.submittedAt).length}</b><span>لسه في الامتحان</span></div>`;
  renderAdminTable();
  renderAdminExams();
  $('#admin-open').checked = state.settings.open !== false;
  $('#admin-passmark').value = state.settings.passMark || 75;
}

function renderAdminTable() {
  const q = ($('#admin-search').value || '').trim();
  const rows = state.attempts
    .filter((x) => !q || x.name.includes(q) || String(x.phone).includes(q))
    .sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)))
    .map((x) => `<tr>
      <td>${esc(x.name)}</td>
      <td>${esc(x.phone)}</td>
      <td>${esc(x.examTitle || x.examId)}</td>
      <td class="${x.passed ? 'pass' : x.submittedAt ? 'fail' : ''}">${x.submittedAt ? (x.percent + '%') : '—'}</td>
      <td>${x.serial ? esc(x.serial) : '—'}</td>
      <td>${esc(fmtDate(x.startedAt))}</td>
      <td>${x.submittedAt ? esc(fmtDate(x.submittedAt)) : '—'}</td>
      <td>${x.tabSwitches || 0}</td>
      <td><button class="btn btn-ghost btn-sm" data-view="${esc(x.attemptId)}">تفاصيل</button> <button class="btn btn-ghost btn-sm" data-del="${esc(x.attemptId)}">مسح الدخول</button></td>
    </tr>`).join('');
  $('#admin-table tbody').innerHTML = rows || '<tr><td colspan="9">مفيش بيانات لسه.</td></tr>';
  $$('#admin-table [data-view]').forEach((b) => b.addEventListener('click', () => openStudent(b.dataset.view)));
  $$('#admin-table [data-del]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('مسح دخول الطالب ده؟ هيقدر يدخل تاني من جديد.')) return;
    try {
      await Store.admin(state.adminPass, 'reset', { attemptId: b.dataset.del });
      state.attempts = state.attempts.filter((x) => x.attemptId !== b.dataset.del);
      renderAdmin();
      toast('اتمسح — الطالب يقدر يدخل تاني');
    } catch (e) { toast(e.message || 'فشل المسح'); }
  }));
}

function renderAdminExams() {
  const builtin = BUILTIN_EXAMS.map((e) => `<div class="admin-exam"><span><b>${esc(e.title)}</b> · ${e.questions.length} سؤال · ${e.durationMinutes} دقيقة</span><span class="pill">أساسي</span></div>`).join('');
  const custom = state.custom.map((e) => `<div class="admin-exam"><span><b>${esc(e.title)}</b> · ${(e.questions || []).length} سؤال · ${e.durationMinutes} دقيقة</span>
    <span><span class="pill teal">مرفوع</span> <button class="btn btn-ghost btn-sm" data-delexam="${esc(e.id)}">حذف</button></span></div>`).join('');
  $('#admin-exams').innerHTML = builtin + custom;
  $$('#admin-exams [data-delexam]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('حذف مجموعة الأسئلة دي؟')) return;
    try {
      await Store.admin(state.adminPass, 'delete-exam', { id: b.dataset.delexam });
      state.custom = state.custom.filter((e) => e.id !== b.dataset.delexam);
      state.exams = allExams(state.custom);
      renderAdmin();
      renderExamCards();
      toast('اتحذفت');
    } catch (e) { toast(e.message || 'فشل الحذف'); }
  }));
}

async function uploadExam() {
  const file = $('#admin-exam-file').files[0];
  if (!file) { toast('اختار ملف JSON الأول'); return; }
  try {
    const text = await file.text();
    const exam = JSON.parse(text);
    const v = validateExam(exam);
    if (!v.ok) { alert('الملف فيه أخطاء:\n' + v.errors.slice(0, 12).join('\n')); return; }
    await Store.admin(state.adminPass, 'save-exam', { exam });
    state.custom = state.custom.filter((e) => e.id !== exam.id).concat(exam);
    state.exams = allExams(state.custom);
    renderAdmin();
    renderExamCards();
    toast('تم رفع مجموعة الأسئلة ✓');
  } catch (e) {
    alert('فشل: ' + (e.message || 'ملف غير صالح'));
  }
}

function downloadTemplate() {
  const tpl = {
    id: 'new-exam',
    title: 'امتحان جديد',
    subject: 'مادة',
    stage: 'الثانوية العامة',
    durationMinutes: 20,
    passMark: 75,
    version: 1,
    updated: new Date().toISOString().slice(0, 10),
    description: 'وصف قصير للامتحان.',
    questions: [{
      id: 'q1', unit: 'الوحدة الأولى', difficulty: 'متوسط',
      text: 'نص السؤال هنا؟',
      options: ['اختيار ١', 'اختيار ٢', 'اختيار ٣', 'اختيار ٤'],
      answer: 0,
      explanation: 'شرح الإجابة الصحيحة خطوة بخطوة.'
    }]
  };
  const blob = new Blob([JSON.stringify(tpl, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'exam-template.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

async function saveSettings() {
  const settings = {
    open: $('#admin-open').checked,
    passMark: Number($('#admin-passmark').value) || 75
  };
  try {
    await Store.admin(state.adminPass, 'settings', settings);
    state.settings = { ...state.settings, ...settings };
    $('#admin-settings-msg').textContent = 'اتحفظت ✓';
    toast('الإعدادات اتحفظت');
  } catch (e) {
    $('#admin-settings-msg').textContent = 'فشل: ' + (e.message || '');
  }
}
