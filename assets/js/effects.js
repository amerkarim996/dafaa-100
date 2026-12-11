// المؤثرات: جزيئات الخلفية، الكونفيتي، الأصوات، التوست
const COLORS = ['#f5c451', '#ffe9a8', '#8b5cf6', '#22d3ee', '#34d399', '#fb7185'];

/* ---------------- particles ---------------- */
export function initParticles(canvas) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let w, h, dots = [], raf = null;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function size() {
    w = canvas.width = canvas.offsetWidth * devicePixelRatio;
    h = canvas.height = canvas.offsetHeight * devicePixelRatio;
  }
  function build() {
    const count = Math.min(90, Math.round((window.innerWidth * window.innerHeight) / 22000));
    dots = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      r: (Math.random() * 1.8 + 0.5) * devicePixelRatio,
      vx: (Math.random() - 0.5) * 0.22 * devicePixelRatio,
      vy: (Math.random() - 0.5) * 0.22 * devicePixelRatio,
      a: Math.random() * 0.5 + 0.18,
      c: COLORS[Math.floor(Math.random() * COLORS.length)]
    }));
  }
  function frame() {
    ctx.clearRect(0, 0, w, h);
    for (const d of dots) {
      d.x += d.vx; d.y += d.vy;
      if (d.x < 0 || d.x > w) d.vx *= -1;
      if (d.y < 0 || d.y > h) d.vy *= -1;
      ctx.globalAlpha = d.a;
      ctx.fillStyle = d.c;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  }
  size(); build();
  if (!reduced) frame();
  window.addEventListener('resize', () => { size(); build(); });
  return () => { if (raf) cancelAnimationFrame(raf); };
}

/* ---------------- confetti ---------------- */
export function confetti(canvas, { duration = 2600, power = 1 } = {}) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = (canvas.width = window.innerWidth * devicePixelRatio);
  const h = (canvas.height = window.innerHeight * devicePixelRatio);
  const pieces = [];
  const n = Math.round(150 * power);
  for (let i = 0; i < n; i++) {
    pieces.push({
      x: w / 2 + (Math.random() - 0.5) * w * 0.5,
      y: h * (0.32 + Math.random() * 0.12),
      vx: (Math.random() - 0.5) * 13 * devicePixelRatio,
      vy: (Math.random() * -13 - 3) * devicePixelRatio,
      g: (0.16 + Math.random() * 0.1) * devicePixelRatio,
      s: (Math.random() * 7 + 4) * devicePixelRatio,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.3,
      c: COLORS[Math.floor(Math.random() * COLORS.length)],
      life: 1
    });
  }
  const start = performance.now();
  function frame(now) {
    const t = now - start;
    ctx.clearRect(0, 0, w, h);
    for (const p of pieces) {
      p.vy += p.g; p.x += p.vx; p.y += p.vy; p.vx *= 0.995; p.rot += p.vr;
      if (t > duration * 0.62) p.life -= 0.02;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    }
    if (t < duration) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, w, h);
  }
  requestAnimationFrame(frame);
}

/* ---------------- sound (WebAudio, مفيش ملفات) ---------------- */
let audioCtx = null;
let muted = localStorage.getItem('da100.muted') === '1';

function ctx() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function tone(freq, start, dur, { type = 'sine', gain = 0.12 } = {}) {
  const ac = ctx();
  if (!ac || muted) return;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime + start);
  g.gain.setValueAtTime(0.0001, ac.currentTime + start);
  g.gain.exponentialRampToValueAtTime(gain, ac.currentTime + start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(ac.currentTime + start);
  osc.stop(ac.currentTime + start + dur + 0.05);
}

export const Sound = {
  get muted() { return muted; },
  toggle() {
    muted = !muted;
    localStorage.setItem('da100.muted', muted ? '1' : '0');
    if (!muted) this.click();
    return muted;
  },
  click() { tone(520, 0, 0.08, { type: 'triangle', gain: 0.07 }); },
  select() { tone(660, 0, 0.07, { type: 'sine', gain: 0.08 }); tone(880, 0.06, 0.09, { type: 'sine', gain: 0.06 }); },
  correct() { tone(660, 0, 0.12); tone(880, 0.1, 0.16); },
  wrong() { tone(200, 0, 0.18, { type: 'sawtooth', gain: 0.08 }); },
  tick() { tone(1200, 0, 0.03, { type: 'square', gain: 0.03 }); },
  fanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => tone(f, i * 0.14, 0.5, { type: 'triangle', gain: 0.11 }));
    tone(1318.5, 0.62, 0.9, { type: 'sine', gain: 0.09 });
  }
};

/* ---------------- toast ---------------- */
let toastTimer = null;
export function toast(msg, ms = 3200) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
