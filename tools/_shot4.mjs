import puppeteer from 'puppeteer';
import { spawn } from 'node:child_process';
import { BUILTIN_EXAMS } from '/home/sandbox/da100/data/exams/index.js';
const server = spawn('node', ['tools/serve-mock.mjs'], { cwd: process.cwd(), env: { ...process.env, PORT: '4177' } });
server.stderr.on('data', (d) => process.stderr.write('srv: ' + d));
await new Promise((r) => setTimeout(r, 1200));
const errors = [];
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1360, height: 950 });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('dialog', async (d) => { await d.accept(); });
const base = 'http://localhost:4177/';
const exam = BUILTIN_EXAMS[0];

async function run(name, phone, correctCount) {
  await page.goto(base + '#/entry/' + exam.id, { waitUntil: 'networkidle2' });
  await page.type('#entry-name', name);
  await page.type('#entry-phone', phone);
  await page.select('#entry-track', 'علمي رياضة');
  await page.select('#entry-track', 'علمي رياضة');
  await page.click('#entry-agree');
  await page.click('#entry-submit');
  await page.waitForFunction(() => location.hash === '#/exam', { timeout: 10000 });
  for (let i = 0; i < exam.questions.length; i++) {
    const q = exam.questions[i];
    const idx = i < correctCount ? q.answer : (q.answer + 1) % 4;
    await page.waitForSelector(`#qoptions .opt[data-i="${idx}"]`, { visible: true, timeout: 5000 });
    await new Promise((r) => setTimeout(r, 180));
    await page.click(`#qoptions .opt[data-i="${idx}"]`);
    if (i < exam.questions.length - 1) await page.click('#btn-next');
    await new Promise((r) => setTimeout(r, 130));
  }
  await page.click('#btn-submit');
  await page.waitForFunction(() => location.hash === '#/result', { timeout: 10000 });
  await new Promise((r) => setTimeout(r, 500));
  return { percent: await page.$eval('#score-percent', (e) => e.textContent), frac: await page.$eval('#score-frac', (e) => e.textContent) };
}

console.log('mode:', await page.evaluate(async () => (await fetch('api/health')).then((r) => r.json())).then((j) => j.mode + '/configured=' + j.configured));
const a = await run('أحمد محمد علي حسن', '01012345678', 10);
console.log('student1 server result:', a);
// محاولة دخول تانية بنفس الرقم = مرفوضة
await page.goto(base + '#/entry/' + exam.id, { waitUntil: 'networkidle2' });
await page.type('#entry-name', 'أحمد محمد علي حسن');
await page.type('#entry-phone', '01012345678');
await page.select('#entry-track', 'علمي رياضة');
  await page.click('#entry-agree');
await page.click('#entry-submit');
await new Promise((r) => setTimeout(r, 1500));
console.log('second attempt error:', await page.$eval('#entry-err', (e) => e.textContent.trim()));
await page.screenshot({ path: '/downloads/da100-15-one-time-block.png' });

const b = await run('منة الله سيد إبراهيم', '01198765432', 7);
console.log('student2 server result:', b);

// لوحة الإدارة
await page.goto(base + '#/admin', { waitUntil: 'networkidle2' });
await page.type('#admin-pass', 'test-admin-pass');
await page.click('#admin-form button[type=submit]');
await page.waitForSelector('#admin-panel:not([hidden])', { timeout: 10000 });
await new Promise((r) => setTimeout(r, 800));
await page.screenshot({ path: '/downloads/da100-16-admin-panel.png', fullPage: true });
console.log('kpis:', await page.$eval('#admin-kpis', (e) => e.innerText.replace(/\n/g, ' | ')));
console.log('rows:', await page.$$eval('#admin-table tbody tr', (rs) => rs.map((r) => r.innerText.replace(/\t/g, ' / ').slice(0, 120))));
console.log('errors:', errors.length ? errors : 'none');
await browser.close(); server.kill();
