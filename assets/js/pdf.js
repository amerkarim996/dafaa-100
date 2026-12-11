// توليد ملف PDF حقيقي (A4) من كانفس الشهادة بدون أي مكتبة خارجية
function jpegBytes(canvas) {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const b64 = dataUrl.split(',')[1];
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

const enc = new TextEncoder();

export function buildCertificatePdf(img, imgWidth, imgHeight) {
  const canvas = { width: imgWidth, height: imgHeight };
  const landscape = canvas.width >= canvas.height;
  const pw = landscape ? 841.89 : 595.28;   // A4 بالنقاط، بالاتجاه المناسب
  const ph = landscape ? 595.28 : 841.89;
  const margin = 0;                          // الشهادة تملأ الصفحة بحوافها
  const maxW = pw - margin * 2;
  const scale = Math.min(maxW / canvas.width, (ph - margin * 2) / canvas.height);
  const w = canvas.width * scale;
  const h = canvas.height * scale;
  const x = (pw - w) / 2;
  const y = (ph - h) / 2;

  const parts = [];
  const offsets = [];
  let length = 0;
  const push = (data) => {
    const bytes = typeof data === 'string' ? enc.encode(data) : data;
    parts.push(bytes);
    length += bytes.length;
  };

  const content = `q\n${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm\n/Im0 Do\nQ\n`;
  const contentBytes = enc.encode(content);

  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  const addObj = (body) => {
    offsets.push(length);
    push(body);
  };

  addObj('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  addObj('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  addObj(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);
  // صورة JPEG
  offsets.push(length);
  push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`);
  push(img);
  push('\nendstream\nendobj\n');
  // محتوى الصفحة
  offsets.push(length);
  push(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
  push(contentBytes);
  push('endstream\nendobj\n');

  const xrefStart = length;
  let xref = `xref\n0 6\n0000000000 65535 f \n`;
  for (const off of offsets) xref += String(off).padStart(10, '0') + ' 00000 n \n';
  push(xref);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  return new Blob(parts, { type: 'application/pdf' });
}

export function certificatePdfBlob(canvas) {
  return buildCertificatePdf(jpegBytes(canvas), canvas.width, canvas.height);
}

export function downloadPdf(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
