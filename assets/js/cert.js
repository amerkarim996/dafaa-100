// رسم شهادة التقدير على canvas (1600×1130) بالكامل بدون صور خارجية
const GOLD = '#f5c451';
const GOLD_LIGHT = '#ffe9a8';
const INK = '#f4f7ff';

function arabicFont(size, weight = '700') {
  return `${weight} ${size}px Tajawal, Cairo, "Segoe UI", system-ui, sans-serif`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ornament(ctx, x, y, s, flip = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip, 1);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(s, 0);
  ctx.moveTo(0, 0); ctx.lineTo(0, s);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(s * 0.42, s * 0.42, s * 0.14, 0, Math.PI * 2);
  ctx.fillStyle = GOLD;
  ctx.fill();
  ctx.restore();
}


function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawPortrait(ctx, img, x, y, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  if (img) {
    const side = Math.min(img.width, img.height);
    const sx = (img.width - side) / 2;
    const sy = 0;
    ctx.drawImage(img, sx, sy, side, side, x - r, y - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = '#16204a';
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(245,196,81,.9)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

function wrapText(ctx, text, maxWidth) {
  const words = String(text).split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export async function renderCertificate(canvas, data) {
  if (!canvas) return;
  if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch {} }
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;

  // خلفية
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0a1029');
  bg.addColorStop(0.5, '#111a3f');
  bg.addColorStop(1, '#080d20');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // أشعة ضوء خفيفة
  const glow = ctx.createRadialGradient(W * 0.5, H * 0.18, 40, W * 0.5, H * 0.18, W * 0.75);
  glow.addColorStop(0, 'rgba(139,92,246,.35)');
  glow.addColorStop(0.55, 'rgba(34,211,238,.09)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // إطار مزدوج
  ctx.strokeStyle = 'rgba(245,196,81,.9)';
  ctx.lineWidth = 6;
  roundRect(ctx, 34, 34, W - 68, H - 68, 26);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(245,196,81,.35)';
  ctx.lineWidth = 2;
  roundRect(ctx, 52, 52, W - 104, H - 104, 18);
  ctx.stroke();

  // نجوم صغيرة في الأركان
  ornament(ctx, 84, 84, 70, 1);
  ornament(ctx, W - 84, 84, 70, -1);
  ornament(ctx, 84, H - 84, 70, 1);
  ornament(ctx, W - 84, H - 84, 70, -1);

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';

  // شعار
  ctx.save();
  ctx.beginPath();
  ctx.arc(W / 2, 176, 58, 0, Math.PI * 2);
  const badge = ctx.createLinearGradient(W / 2 - 58, 118, W / 2 + 58, 234);
  badge.addColorStop(0, GOLD_LIGHT);
  badge.addColorStop(1, '#d9a531');
  ctx.fillStyle = badge;
  ctx.fill();
  ctx.fillStyle = '#1a1305';
  ctx.font = arabicFont(34, '900');
  ctx.fillText('100%', W / 2, 190);
  ctx.restore();

  ctx.fillStyle = GOLD_LIGHT;
  ctx.font = arabicFont(30, '700');
  ctx.fillText('دفعة الـ100% · منصة امتحانات الثانوية العامة', W / 2, 292);

  // العنوان
  ctx.fillStyle = GOLD;
  ctx.font = arabicFont(96, '900');
  ctx.fillText('شهادة تقدير', W / 2, 404);

  ctx.strokeStyle = 'rgba(245,196,81,.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 190, 432); ctx.lineTo(W / 2 + 190, 432);
  ctx.stroke();

  ctx.fillStyle = '#c9d2ee';
  ctx.font = arabicFont(30, '500');
  ctx.fillText('تُمنح هذه الشهادة إلى', W / 2, 500);

  // الاسم
  const name = data.name || 'طالب';
  let nameSize = 86;
  ctx.font = arabicFont(nameSize, '900');
  while (ctx.measureText(name).width > W - 320 && nameSize > 44) {
    nameSize -= 4;
    ctx.font = arabicFont(nameSize, '900');
  }
  const nameGrad = ctx.createLinearGradient(W * 0.2, 0, W * 0.8, 0);
  nameGrad.addColorStop(0, GOLD_LIGHT);
  nameGrad.addColorStop(0.5, '#ffffff');
  nameGrad.addColorStop(1, GOLD);
  ctx.fillStyle = nameGrad;
  ctx.shadowColor = 'rgba(245,196,81,.45)';
  ctx.shadowBlur = 24;
  ctx.fillText(name, W / 2, 606);
  ctx.shadowBlur = 0;

  ctx.strokeStyle = 'rgba(245,196,81,.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 260, 640); ctx.lineTo(W / 2 + 260, 640);
  ctx.stroke();

  // نص الشهادة
  ctx.fillStyle = INK;
  ctx.font = arabicFont(33, '500');
  const percent = Number(data.percent || 0).toFixed(1).replace(/\.0$/, '');
  const body1 = `لحصوله على نسبة ${percent}% في ${data.examTitle || 'امتحان الثانوية العامة'}`;
  const body2 = `وذلك بتقدير ${data.grade || 'ممتاز'} · بتاريخ ${data.dateText || ''}`;
  ctx.fillText(body1, W / 2, 700);
  ctx.fillStyle = '#b9c3e2';
  ctx.font = arabicFont(28, '500');
  ctx.fillText(body2, W / 2, 748);

  // شريط إنجليزي منفصل بمساحة تنفس فوقه وتحته
  ctx.fillStyle = '#ffe9a8';
  ctx.font = arabicFont(30, '800');
  const enLine = 'Group 100% congratulates you';
  ctx.fillText(enLine, W / 2, 814);
  const enW = ctx.measureText(enLine).width;
  ctx.strokeStyle = 'rgba(245,196,81,.45)';
  ctx.lineWidth = 2;
  const ruleY = 806;
  const ruleGap = enW / 2 + 46;
  [1, -1].forEach((dir) => {
    ctx.beginPath();
    ctx.moveTo(W / 2 + dir * ruleGap, ruleY);
    ctx.lineTo(W / 2 + dir * (ruleGap + 90), ruleY);
    ctx.stroke();
  });

  const lines = wrapText(ctx, 'مع تمنياتنا بدوام التوفيق والتفوق، ومزيد من الإنجاز في رحلتك الدراسية.', W - 420);
  ctx.fillStyle = '#9aa6c8';
  ctx.font = arabicFont(24, '400');
  lines.slice(0, 1).forEach((l, i) => ctx.fillText(l, W / 2, 874 + i * 30));

  // التوقيعات
  const sigY = 972;
  ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(245,196,81,.6)';
  ctx.lineWidth = 2;
  [W * 0.26, W * 0.74].forEach((x) => {
    ctx.beginPath(); ctx.moveTo(x - 110, sigY); ctx.lineTo(x + 110, sigY); ctx.stroke();
  });
  const [ziadImg, amerImg] = await Promise.all([
    loadImage(new URL('../img/founder-a.jpg', import.meta.url).href),
    loadImage(new URL('../img/founder-b.jpg', import.meta.url).href),
  ]);
  drawPortrait(ctx, ziadImg, W * 0.26 + 118, sigY - 32, 25);
  drawPortrait(ctx, amerImg, W * 0.74 - 118, sigY - 32, 25);
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = arabicFont(34, '800');
  ctx.fillText('Amer', W * 0.74, sigY - 20);
  ctx.fillText('Ziad', W * 0.26, sigY - 20);
  ctx.fillStyle = '#8f9bbd';
  ctx.font = arabicFont(21, '500');
  ctx.fillText('إدارة المنصة', W * 0.74, sigY + 32);
  ctx.fillText('إدارة المنصة', W * 0.26, sigY + 32);

  // ختم
  ctx.save();
  ctx.translate(W / 2, 944);
  ctx.strokeStyle = 'rgba(245,196,81,.75)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.font = arabicFont(10, '800');
  ctx.fillText('شهادة معتمدة', 0, -8);
  ctx.font = arabicFont(17, '900');
  ctx.fillText('100%', 0, 15);
  ctx.restore();

  // رقم الشهادة وكود التحقق
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(154,166,200,.55)';
  ctx.font = arabicFont(16, '400');
  ctx.fillText('شهادة تقدير صادرة من منصة دفعة الـ100%', W / 2, 1018);

  ctx.fillStyle = '#8f9bbd';
  ctx.font = arabicFont(18, '500');
  ctx.textAlign = 'right';
  ctx.fillText('رقم الشهادة', W - 96, 986);
  ctx.textAlign = 'left';
  ctx.fillText('كود التحقق', 96, 986);

  ctx.direction = 'ltr';
  ctx.fillStyle = '#dbe3ff';
  ctx.font = arabicFont(24, '700');
  ctx.textAlign = 'right';
  ctx.fillText(String(data.serial || '—'), W - 96, 1024);
  ctx.textAlign = 'left';
  ctx.fillText(String(data.code || '—'), 96, 1024);
  ctx.direction = 'rtl';
}

export function downloadCanvas(canvas, filename) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, 'image/png');
}
