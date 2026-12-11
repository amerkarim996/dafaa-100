// تحقق مستقل من مفاتيح الإجابات: كل إجابة رقمية بتُحسب من جديد من الصيغة،
// وكل إجابة رمزية بتُتحقق منها عدديًا (تفاضل/تكامل/نهايات/جذور).
import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILTIN_EXAMS } from '../data/exams/index.js';

const byId = new Map(BUILTIN_EXAMS.flatMap((e) => e.questions.map((q) => [q.id, q])));
const keyOf = (id) => byId.get(id).options[byId.get(id).answer];
const num = (s) => Number(String(s).replace(/[^\d.\-−]/g, '').replace('−', '-'));

test('فيزياء: قانون كولوم — المسافة ×3 ⇒ القوة ÷9', () => {
  const F = (k, q, r) => k * q * q / (r * r);
  assert.ok(Math.abs(F(9e9, 1, 3) / F(9e9, 1, 1) - 1 / 9) < 1e-12);
  assert.equal(keyOf('ph1'), 'F/9');
});

test('فيزياء: كمية الحرارة I²Rt', () => {
  const Q = 0.5 ** 2 * 20 * 120;
  assert.equal(Q, 600);
  assert.ok(keyOf('ph3').startsWith('600'));
});

test('فيزياء: مقاومة التوازي 6Ω ‖ 3Ω', () => {
  const R = 1 / (1 / 6 + 1 / 3);
  assert.equal(R, 2);
  assert.equal(keyOf('ph4'), '2 Ω');
});

test('فيزياء: كثافة الفيض B = μ₀I/2πr مع I×2 و r÷2', () => {
  const B = (I, r) => I / r;
  assert.equal(B(2, 0.5) / B(1, 1), 4);
  assert.equal(keyOf('ph5'), '4 أمثال القيمة الأولى');
});

test('فيزياء: القوة على سلك BIL', () => {
  assert.equal(0.4 * 2 * 0.5, 0.4);
  assert.equal(keyOf('ph6'), '0.4 N');
});

test('فيزياء: معامل الانكسار n = c/v', () => {
  assert.equal(3e8 / 2e8, 1.5);
  assert.equal(keyOf('ph7'), '1.5');
});

test('فيزياء: سرعة الموجة v = fλ', () => {
  assert.equal(500 * 0.68, 340);
  assert.equal(keyOf('ph8'), '340 m/s');
});

test('فيزياء: طاقة الفوتون E = hf', () => {
  const E = 6.6e-34 * 5e14;
  assert.ok(Math.abs(E - 3.3e-19) < 1e-25);
  assert.equal(keyOf('ph10'), '3.3 × 10⁻¹⁹ J');
});

test('كيمياء: pH لحمض ضعيف = -log√(Ka·C)', () => {
  const Ka = 1e-5, C = 0.1;
  const pH = -Math.log10(Math.sqrt(Ka * C));
  assert.ok(Math.abs(pH - 3) < 1e-9);
  assert.equal(keyOf('ch3'), '3');
});

test('كيمياء: ذوبانية AgCl = √Ksp', () => {
  const s = Math.sqrt(1.8e-10);
  assert.ok(Math.abs(s - 1.34e-5) < 1e-7);
  assert.equal(keyOf('ch4'), '1.34 × 10⁻⁵');
});

test('كيمياء: pH لحمض قوي 0.001M', () => {
  assert.equal(-Math.log10(0.001), 3);
  assert.equal(keyOf('ch7'), '3');
});

test('رياضيات: (2+3i)(2−3i) عدد حقيقي = 13', () => {
  const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  assert.deepEqual(mul([2, 3], [2, -3]), [13, 0]);
  assert.equal(num(keyOf('ma1')), 13);
});

test('رياضيات: |3−4i| = 5', () => {
  assert.equal(Math.hypot(3, -4), 5);
  assert.equal(keyOf('ma2'), '5');
});

test('رياضيات: i^2026 = −1', () => {
  const cycle = [1, 1, -1, -1]; // i^0..i^3 بشكل i^(n mod 4) مع i^1 = i
  const pow = (n) => [1, [0, 1], -1, [0, -1]][n % 4];
  const v = pow(2026);
  assert.equal(v, -1);
  assert.equal(keyOf('ma3'), '−1');
});

test('رياضيات: (1+i)² = 2i', () => {
  const sq = [1 - 1, 2 * 1 * 1];
  assert.deepEqual(sq, [0, 2]);
  assert.equal(keyOf('ma4'), '2i');
});

test('رياضيات: x²+16=0 ⇒ x=±4i', () => {
  const roots = [0, 1].map((s) => [0, 4 * (s ? -1 : 1)]);
  roots.forEach(([re, im]) => {
    // (re + im·i)² + 16 = 0
    const sq = [re * re - im * im, 2 * re * im];
    assert.ok(Math.abs(sq[0] + 16) < 1e-12 && Math.abs(sq[1]) < 1e-12);
  });
  assert.equal(keyOf('ma5'), 'x = ±4i');
});

test('رياضيات: نهاية sin(3x)/x عند 0 = 3', () => {
  const f = (x) => Math.sin(3 * x) / x;
  assert.ok(Math.abs(f(1e-7) - 3) < 1e-6);
  assert.equal(keyOf('ma6'), '3');
});

test('رياضيات: مشتقة ln(3x) = 1/x (تحقق عددي)', () => {
  const d = (x) => (Math.log(3 * (x + 1e-6)) - Math.log(3 * (x - 1e-6))) / 2e-6;
  const x = 2.5;
  assert.ok(Math.abs(d(x) - 1 / x) < 1e-6);
  assert.equal(keyOf('ma7'), '1/x');
});

test('رياضيات: ∫₀¹ 3x² dx = 1 (تكامل عددي)', () => {
  let sum = 0, n = 200000;
  for (let i = 0; i < n; i++) { const x = (i + 0.5) / n; sum += 3 * x * x / n; }
  assert.ok(Math.abs(sum - 1) < 1e-6);
  assert.equal(keyOf('ma8'), '1');
});

test('رياضيات: z + 1/z = 2cosθ', () => {
  const th = 0.7;
  const z = [Math.cos(th), Math.sin(th)];
  const inv = [Math.cos(th), -Math.sin(th)];
  assert.ok(Math.abs(z[0] + inv[0] - 2 * Math.cos(th)) < 1e-12);
  assert.ok(Math.abs(z[1] + inv[1]) < 1e-12);
  assert.equal(keyOf('ma9'), '2 cos θ');
});

test('رياضيات: مماس y=x³−3x عند x=2 هو y=9x−16', () => {
  const y = (x) => x ** 3 - 3 * x;
  const dy = (x) => 3 * x * x - 3;
  const m = dy(2), y0 = y(2);
  assert.equal(m, 9);
  assert.equal(y0, 2);
  assert.equal(m * 2 - 16, y0); // النقطة تحقق المعادلة
  assert.equal(keyOf('ma10'), 'y = 9x − 16');
});

test('رياضيات: نهاية (x²−4)/(x−2) عند 2 = 4', () => {
  const f = (x) => (x * x - 4) / (x - 2);
  assert.ok(Math.abs(f(2 + 1e-9) - 4) < 1e-6);
  assert.equal(keyOf('ma11'), '4');
});

test('رياضيات: مجموع جذور x³−6x²+11x−6 = 6 والجذور 1,2,3', () => {
  const p = (x) => x ** 3 - 6 * x * x + 11 * x - 6;
  [1, 2, 3].forEach((r) => assert.equal(p(r), 0));
  assert.equal(1 + 2 + 3, 6);
  assert.equal(keyOf('ma12'), '6');
});

test('إنجليزي: كل سؤال قواعده متسقة مع القاعدة المشروحة', () => {
  const expect = {
    en1: 'had started', en2: 'had', en3: 'was built', en4: 'was',
    en5: 'able to continue for a long time without harming the environment',
    en6: 'in', en7: 'working', en8: 'who', en9: 'will', en10: 'unwilling',
    en11: 'taking', en12: 'was he'
  };
  for (const [id, text] of Object.entries(expect)) assert.equal(keyOf(id), text, id);
});

test('كل سؤال: الإجابة الصح موجودة مرة واحدة بالظبط في الاختيارات', () => {
  for (const exam of BUILTIN_EXAMS) {
    for (const q of exam.questions) {
      assert.ok(q.options[q.answer] !== undefined, q.id);
      const sameText = q.options.filter((o) => o === q.options[q.answer]).length;
      assert.equal(sameText, 1, `${q.id}: نص الإجابة الصح متكرر`);
    }
  }
});

// ===== الأسئلة المقالية: مطابقة متسامحة لكن ليست متهاونة =====
import { answerMatches, parseNumeric, normalizeAnswer, gradeExam, isEssay } from '../assets/js/grade.js';

test('المطابقة: نفس القيمة بصيغ مختلفة تُقبل', () => {
  const q = { modelAnswer: '1/2' };
  for (const given of ['0.5', '١/٢', ' 1 / 2 ', '0.50', '.5', 'الناتج 0.5']) {
    assert.equal(answerMatches(given, q), true, given);
  }
  const q2 = { modelAnswer: '3+ت' };
  assert.equal(answerMatches('3+ت', q2), true);
  assert.equal(answerMatches('3 + ت', q2), true);
});

test('المطابقة: القيمة القريبة تُرفض والفراغ يُرفض', () => {
  const q = { modelAnswer: '1/2' };
  assert.equal(answerMatches('0.51', q), false);
  assert.equal(answerMatches('0.499', q), false);
  assert.equal(answerMatches('', q), false);
  assert.equal(answerMatches('   ', q), false);
  assert.equal(answerMatches(null, q), false);
  assert.equal(answerMatches('تلاتة', q), false);
});

test('المطابقة: ± تقبل الإشارتين', () => {
  const q = { modelAnswer: '±6' };
  assert.equal(answerMatches('6', q), true);
  assert.equal(answerMatches('-6', q), true);
  assert.equal(answerMatches('٦', q), true);
  assert.equal(answerMatches('7', q), false);
});

test('تحويل الأرقام العربية والفارسية', () => {
  assert.equal(normalizeAnswer('١٢٣'), '123');
  assert.equal(normalizeAnswer('۱۲۳'), '123');
  assert.equal(parseNumeric('-٣/٤'), -0.75);
});

test('التصحيح: المقالي بتتحسب في النسبة زي الاختيار', () => {
  const exam = {
    id: 'mix', title: 'خلط', durationMinutes: 10, passMark: 75,
    questions: [
      { id: 'm1', text: 'اختيار', options: ['أ', 'ب', 'ج', 'د'], answer: 0, explanation: 'شرح' },
      { id: 'm2', text: 'اختيار', options: ['أ', 'ب', 'ج', 'د'], answer: 1, explanation: 'شرح' },
      { id: 'e1', type: 'essay', text: 'مقالي', modelAnswer: '1/2', steps: 'خطوات' },
      { id: 'e2', type: 'essay', text: 'مقالي', modelAnswer: '6', steps: 'خطوات' }
    ]
  };
  assert.equal(isEssay(exam.questions[2]), true);
  const all = gradeExam(exam, { m1: 0, m2: 1, e1: '0.5', e2: '٦' });
  assert.equal(all.total, 4);
  assert.equal(all.correct, 4);
  assert.equal(all.percent, 100);
  assert.equal(all.passed, true);
  assert.equal(all.essayCount, 2);

  const three = gradeExam(exam, { m1: 0, m2: 1, e1: '0.6', e2: '' });
  assert.equal(three.correct, 2);
  assert.equal(three.percent, 50);
  assert.equal(three.passed, false);
  assert.equal(three.review[2].isCorrect, false);
  assert.equal(three.review[3].isCorrect, false);
});
