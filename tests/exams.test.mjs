import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILTIN_EXAMS, allExams, findExam, examSummary } from '../data/exams/index.js';
import { gradeExam, validateExam, validateStudent, normalizePhone, normalizeName } from '../assets/js/grade.js';

test('كل امتحان أساسي سليم البنية', () => {
  assert.ok(BUILTIN_EXAMS.length >= 4, 'لازم ٤ امتحانات أساسية على الأقل');
  for (const exam of BUILTIN_EXAMS) {
    const v = validateExam(exam);
    assert.deepEqual(v.errors, [], `${exam.id}: ${v.errors.join(' | ')}`);
    assert.ok(exam.questions.length >= 10, `${exam.id}: عدد الأسئلة قليل`);
  }
});

test('مفيش أسئلة أو اختيارات مكررة', () => {
  for (const exam of BUILTIN_EXAMS) {
    const ids = exam.questions.map((q) => q.id);
    assert.equal(new Set(ids).size, ids.length, `${exam.id}: فيه id مكرر`);
    for (const q of exam.questions) {
      assert.equal(new Set(q.options).size, 4, `${q.id}: اختيارات مكررة`);
      assert.ok(q.options.every((o) => String(o).trim().length > 0), `${q.id}: اختيار فاضي`);
    }
  }
});

test('كل الإجابات الصح موجودة وموزعة مش كلها نفس الاختيار', () => {
  for (const exam of BUILTIN_EXAMS) {
    const dist = [0, 0, 0, 0];
    for (const q of exam.questions) dist[q.answer] += 1;
    assert.equal(dist.reduce((a, b) => a + b, 0), exam.questions.length);
    const max = Math.max(...dist);
    assert.ok(max / exam.questions.length <= 0.6, `${exam.id}: توزيع الإجابات غير طبيعي ${dist.join(',')}`);
  }
});

test('التصحيح: 9 من 12 = 75% بتطلع شهادة', () => {
  const exam = BUILTIN_EXAMS[0];
  const answers = {};
  exam.questions.forEach((q, i) => { if (i < 9) answers[q.id] = q.answer; });
  const r = gradeExam(exam, answers);
  assert.equal(r.correct, 9);
  assert.equal(r.total, 12);
  assert.equal(r.percent, 75);
  assert.equal(r.passed, true);
});

test('التصحيح: 8 من 12 = 66.7% مفيش شهادة', () => {
  const exam = BUILTIN_EXAMS[0];
  const answers = {};
  exam.questions.forEach((q, i) => { if (i < 8) answers[q.id] = q.answer; });
  const r = gradeExam(exam, answers);
  assert.equal(r.correct, 8);
  assert.equal(r.percent, 66.7);
  assert.equal(r.passed, false);
});

test('التصحيح: إجابة غلط أو فاضية بتتحسب غلط', () => {
  const exam = BUILTIN_EXAMS[1];
  const answers = { [exam.questions[0].id]: (exam.questions[0].answer + 1) % 4 };
  const r = gradeExam(exam, answers);
  assert.equal(r.correct, 0);
  assert.equal(r.review[0].isCorrect, false);
  assert.equal(r.review[1].chosen, null);
  assert.equal(r.review[1].isCorrect, false);
});

test('حد الشهادة بيتغير من إعدادات الامتحان', () => {
  const exam = { ...BUILTIN_EXAMS[0], passMark: 50 };
  const answers = {};
  exam.questions.forEach((q, i) => { if (i < 6) answers[q.id] = q.answer; });
  assert.equal(gradeExam(exam, answers).passed, true);
});

test('رفض ملف امتحان بايظ', () => {
  const bad = {
    id: 'bad exam',
    title: 'x',
    durationMinutes: 0,
    questions: [{ id: 'q1', text: 'hi', options: ['a', 'b'], answer: 9 }]
  };
  const v = validateExam(bad);
  assert.equal(v.ok, false);
  assert.ok(v.errors.length >= 3);
});

test('تحقق بيانات الطالب وتنظيف رقم الموبايل', () => {
  assert.equal(validateStudent({ name: 'أحمد محمد علي', phone: '01012345678' }).ok, true);
  assert.equal(validateStudent({ name: 'أحمد', phone: '01012345678' }).ok, false);
  assert.equal(validateStudent({ name: 'Ahmed Mohamed Ali', phone: '0101234567' }).ok, false);
  assert.equal(normalizePhone('+20 101 234 5678'), '01012345678');
  assert.equal(normalizeName('  أحمد   محمد  '), 'أحمد محمد');
});

test('الامتحانات المرفوعة بتضاف من غير ما تبوّظ الأساسية', () => {
  const custom = [{ id: 'physics', title: 'نسخة معدلة', questions: [], durationMinutes: 10, passMark: 75 }];
  const merged = allExams(custom);
  assert.equal(merged.find((e) => e.id === 'physics').title, 'نسخة معدلة');
  assert.ok(findExam('maths'));
  assert.equal(examSummary(BUILTIN_EXAMS[0]).questionCount, 12);
});
