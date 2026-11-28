// Render the build-stage frames used by the tidewaterhq.com homepage cover cross-fade (no three.js on the homepage).
//   npm run dev  (other shell)  then  node scripts/make-cover-frames.mjs [http://127.0.0.1:5195/]
// Writes public/img/cover/stage-{0..3}-{desktop,mobile}.webp  (same hero camera, build progress 0 / 1 / 2 / 3).
import { chromium } from 'playwright';
import sharp from 'sharp';
import fs from 'node:fs';
const base = process.argv[2] ?? 'http://127.0.0.1:5195/';
const only = process.argv[3]; // optional: render a single stage number
const exe = ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const STAGES = [0, 1, 2, 3];
const D = { w: 1440, h: 900, scale: 1, mobile: false, q: '&dist=1.2' };
const M = { w: 390, h: 440, scale: 2, mobile: true, q: '&lift=0.04&dist=1.14' };
async function grab({ w, h, scale, mobile, q }, build) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage();
  await page.goto(`${base}?poster=1&step=0&build=${build}&tier=high&noguard&snap${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.classList.contains('gl-ready'), null, { timeout: 120000 });
  await page.waitForTimeout(5000);
  const buf = await page.screenshot();
  await ctx.close();
  return buf;
}
fs.mkdirSync('public/img/cover', { recursive: true });
for (const s of STAGES) {
  if (only !== undefined && +only !== s) continue;
  await sharp(await grab(D, s)).webp({ quality: 78 }).toFile(`public/img/cover/stage-${s}-desktop.webp`);
  await sharp(await grab(M, s)).webp({ quality: 76 }).toFile(`public/img/cover/stage-${s}-mobile.webp`);
  console.log('stage', s, 'done');
}
for (const f of fs.readdirSync('public/img/cover')) console.log(f, (fs.statSync('public/img/cover/' + f).size / 1024).toFixed(0) + ' KB');
await browser.close();
