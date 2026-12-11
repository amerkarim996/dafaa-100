import { listRecords } from './_lib.js';
import { isConfigured } from './_gh.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function svg(cert) {
  const name = esc(cert.name);
  const pct = Number(cert.percent || 0).toFixed(1).replace(/\.0$/, '');
  const date = new Date(cert.issuedAt || Date.now());
  const dateText = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1130" viewBox="0 0 1600 1130">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0a1029"/><stop offset="0.5" stop-color="#111a3f"/><stop offset="1" stop-color="#080d20"/>
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ffe9a8"/><stop offset="0.5" stop-color="#ffffff"/><stop offset="1" stop-color="#f5c451"/>
    </linearGradient>
  </defs>
  <rect width="1600" height="1130" fill="url(#bg)"/>
  <rect x="34" y="34" width="1532" height="1062" rx="26" fill="none" stroke="#f5c451" stroke-width="6"/>
  <rect x="52" y="52" width="1496" height="1026" rx="18" fill="none" stroke="#f5c451" stroke-opacity="0.35" stroke-width="2"/>
  <circle cx="800" cy="176" r="58" fill="#f5c451"/>
  <text x="800" y="190" text-anchor="middle" font-family="Tajawal, Cairo, sans-serif" font-size="34" font-weight="900" fill="#1a1305">100%</text>
  <text x="800" y="292" text-anchor="middle" font-family="Tajawal, Cairo, sans-serif" font-size="30" fill="#ffe9a8" direction="rtl">دفعة الـ100% · منصة امتحانات الثانوية العامة</text>
  <text x="800" y="404" text-anchor="middle" font-family="Tajawal, Cairo, sans-serif" font-size="96" font-weight="900" fill="#f5c451" direction="rtl">شهادة تقدير</text>
  <line x1="610" y1="432" x2="990" y2="432" stroke="#f5c451" stroke-opacity="0.55" stroke-width="2"/>
  <text x="800" y="500" text-anchor="middle" font-family="Tajawal, Cairo, sans-serif" font-size="30" fill="#c9d2ee" direction="rtl">تُمنح هذه الشهادة إلى</text>
  <text x="800" y="606" text-anchor="middle" font-family="Tajawal, Cairo, sans-serif" font-size="82" font-weight="900" fill="url(#gold)" direction="rtl">${name}</text>
  <line x1="540" y1="640" x2="1060" y2="640" stroke="#f5c451" stroke-opacity="0.5" stroke-width="2"/>
  <text x="800" y="712" text-anchor="middle" font-family="Tajawal, Cairo, sans-serif" font-size="33" fill="#f4f7ff" direction="rtl">لحصوله على نسبة ${esc(pct)}% في ${esc(cert.examTitle || 'امتحان الثانوية العامة')}</text>
  <text x="800" y="764" text-anchor="middle" font-family="Tajawal, Cairo, sans-serif" font-size="28" fill="#b9c3e2" direction="rtl">وذلك بتاريخ ${esc(dateText)}</text>
  <line x1="1014" y1="920" x2="1274" y2="920" stroke="#f5c451" stroke-opacity="0.6" stroke-width="2"/>
  <text x="1144" y="902" text-anchor="middle" font-family="Tajawal, Cairo, sans-serif" font-size="34" font-weight="800" fill="#f4f7ff">Amer</text>
  <text x="1144" y="954" text-anchor="middle" font-family="Tajawal, Cairo, sans-serif" font-size="21" fill="#8f9bbd" direction="rtl">إدارة المنصة</text>
  <line x1="326" y1="920" x2="586" y2="920" stroke="#f5c451" stroke-opacity="0.6" stroke-width="2"/>
  <text x="456" y="902" text-anchor="middle" font-family="Tajawal, Cairo, sans-serif" font-size="34" font-weight="800" fill="#f4f7ff">Ziad</text>
  <text x="456" y="954" text-anchor="middle" font-family="Tajawal, Cairo, sans-serif" font-size="21" fill="#8f9bbd" direction="rtl">إدارة المنصة</text>
  <circle cx="800" cy="890" r="58" fill="none" stroke="#f5c451" stroke-opacity="0.75" stroke-width="4"/>
  <text x="800" y="884" text-anchor="middle" font-family="Tajawal, Cairo, sans-serif" font-size="15" font-weight="800" fill="#f5c451" direction="rtl">شهادة معتمدة</text>
  <text x="800" y="916" text-anchor="middle" font-family="Tajawal, Cairo, sans-serif" font-size="24" font-weight="900" fill="#f5c451">100%</text>
  <text x="1504" y="1010" text-anchor="end" font-family="Tajawal, Cairo, sans-serif" font-size="20" fill="#8f9bbd" direction="rtl">رقم الشهادة: ${esc(cert.serial)}</text>
  <text x="96" y="1010" text-anchor="start" font-family="Tajawal, Cairo, sans-serif" font-size="20" fill="#8f9bbd" direction="rtl">كود التحقق: ${esc(cert.code || '—')}</text>
</svg>`;
}

// شهادة مولّدة على السيرفر: /api/certificate?serial=...&code=...
export default async function handler(req, res) {
  if (req.method !== 'GET') { res.status(405).end('method not allowed'); return; }
  if (!isConfigured()) { res.status(503).end('not configured'); return; }
  const serial = String((req.query && req.query.serial) || '').trim().toUpperCase();
  const code = String((req.query && req.query.code) || '').trim().toUpperCase();
  if (!serial) { res.status(400).end('serial required'); return; }
  try {
    const records = await listRecords();
    const hit = records.find((r) => r.serial && String(r.serial).toUpperCase() === serial);
    if (!hit) { res.status(404).end('not found'); return; }
    if (code && String(hit.certificate?.code || '').toUpperCase() !== code) { res.status(403).end('bad code'); return; }
    res.setHeader('content-type', 'image/svg+xml; charset=utf-8');
    res.setHeader('cache-control', 'public, max-age=300');
    res.status(200).end(svg({
      name: hit.name, percent: hit.percent, examTitle: hit.examTitle,
      serial: hit.serial, code: hit.certificate?.code, issuedAt: hit.submittedAt
    }));
  } catch {
    res.status(502).end('store error');
  }
}
