import physics from './physics.js';
import chemistry from './chemistry.js';
import maths from './maths.js';
import english from './english.js';

export const BUILTIN_EXAMS = [physics, chemistry, maths, english];

export function examSummary(exam) {
  return {
    id: exam.id,
    title: exam.title,
    subject: exam.subject,
    stage: exam.stage,
    durationMinutes: exam.durationMinutes,
    passMark: exam.passMark,
    description: exam.description,
    version: exam.version,
    updated: exam.updated,
    questionCount: Array.isArray(exam.questions) ? exam.questions.length : 0,
    units: [...new Set((exam.questions || []).map((q) => q.unit))].filter(Boolean)
  };
}

export function allExams(custom = []) {
  const map = new Map();
  for (const e of BUILTIN_EXAMS) map.set(e.id, e);
  for (const e of custom || []) if (e && e.id) map.set(e.id, e);
  return [...map.values()];
}

export function findExam(id, custom = []) {
  return allExams(custom).find((e) => e.id === id) || null;
}
