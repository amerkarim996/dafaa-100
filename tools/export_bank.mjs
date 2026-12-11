// يصدّر بنك الأسئلة من ملفات JS إلى bank/exams.json (المصدر المشترك لباقي الأدوات)
import fs from 'node:fs';
import { BUILTIN_EXAMS } from '../data/exams/index.js';
fs.writeFileSync(new URL('../bank/exams.json', import.meta.url), JSON.stringify({ generatedAt: new Date().toISOString(), exams: BUILTIN_EXAMS }, null, 2));
console.log('bank/exams.json written:', BUILTIN_EXAMS.length, 'exams,', BUILTIN_EXAMS.reduce((a, e) => a + e.questions.length, 0), 'questions');
