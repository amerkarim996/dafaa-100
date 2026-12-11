import crypto from 'node:crypto';
import { BUILTIN_EXAMS } from '../data/exams/index.js';
import { validateStudent, validateExam, normalizePhone, normalizeName } from '../assets/js/grade.js';
import { getJson, listDir, putJson } from './_gh.js';

export const DEFAULT_SETTINGS = { open: true, passMark: 75, entryPolicy: 'once' };

export function json(res, status, body) {
  res.status(status).setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

export function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  return {};
}

export function hash(s) {
  return crypto.createHash('sha256').update(String(s)).digest('hex');
}

export function attemptKey(phone, examId, policy) {
  const seed = policy === 'per-exam' ? `${phone}|${examId}` : `${phone}`;
  return 'a_' + hash(seed).slice(0, 24);
}

export function checkAdmin(password) {
  const expected = process.env.ADMIN_PASSWORD || '';
  if (!expected || !password) return false;
  const a = Buffer.from(hash(password));
  const b = Buffer.from(hash(expected));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function loadSettings() {
  const file = await getJson('settings.json');
  return { ...DEFAULT_SETTINGS, ...(file ? file.data : {}) };
}

export async function saveSettings(patch) {
  const current = await loadSettings();
  const file = await getJson('settings.json');
  const next = { ...current };
  if (typeof patch.open === 'boolean') next.open = patch.open;
  if (Number.isFinite(Number(patch.passMark))) {
    const pm = Math.round(Number(patch.passMark));
    if (pm >= 1 && pm <= 100) next.passMark = pm;
  }
  if (patch.entryPolicy === 'once' || patch.entryPolicy === 'per-exam') next.entryPolicy = patch.entryPolicy;
  await putJson('settings.json', next, 'settings update', file ? file.sha : undefined);
  return next;
}

export async function customExams() {
  const entries = await listDir('exams');
  const out = [];
  for (const entry of entries) {
    if (!entry.name.endsWith('.json')) continue;
    const file = await getJson(`exams/${entry.name}`);
    if (file && file.data && file.data.id) out.push(file.data);
  }
  return out;
}

export async function findExamById(id) {
  const builtin = BUILTIN_EXAMS.find((e) => e.id === id);
  if (builtin) return builtin;
  const file = await getJson(`exams/${encodeURIComponent(id)}.json`);
  return file ? file.data : null;
}

export async function listRecords() {
  const entries = await listDir('records');
  const out = [];
  for (const entry of entries) {
    if (!entry.name.endsWith('.json')) continue;
    const file = await getJson(`records/${entry.name}`);
    if (file && file.data) out.push({ ...file.data, _sha: file.sha, _path: `records/${entry.name}` });
  }
  return out;
}

export function publicRecord(r) {
  return {
    attemptId: r.attemptId,
    name: r.name,
    phone: r.phone,
    examId: r.examId,
    examTitle: r.examTitle,
    track: r.track || '',
    startedAt: r.startedAt,
    submittedAt: r.submittedAt || null,
    percent: r.percent != null ? r.percent : null,
    passed: Boolean(r.passed),
    serial: r.serial || null,
    tabSwitches: r.tabSwitches || 0
  };
}

export function makeSerial() {
  const d = new Date();
  const stamp = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `100-${stamp}-${rand}`;
}

export { validateStudent, validateExam, normalizePhone, normalizeName };
