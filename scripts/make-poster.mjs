// Render the hero frame to static posters (LCP image + no-WebGL / reduced-motion / low-power fallback).
//   npm run dev  (in another shell)   then   node scripts/make-poster.mjs [http://127.0.0.1:5195/]
// Writes public/img/poster-desktop.{webp,jpg} (1440x900) and public/img/poster-mobile.webp (780x1688).
import { chromium } from 'playwright';
import sharp from 'sharp';
import fs from 'node:fs';
const base = process.argv[2] ?? 'http://127.0.0.1:5195/';
const exe = ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
async function grab({ w, h, scale, mobile }, out) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage();
  await page.goto(`${base}?poster=1&step=0&tier=high&noguard`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.classList.contains('gl-ready'), null, { timeout: 120000 });
  await page.waitForTimeout(6000);
  const buf = await page.screenshot();
  await ctx.close();
  return buf;
}
fs.mkdirSync('public/img', { recursive: true });
const d = await grab({ w: 1440, h: 900, scale: 1, mobile: false });
await sharp(d).webp({ quality: 80 }).toFile('public/img/poster-desktop.webp');
await sharp(d).jpeg({ quality: 80, mozjpeg: true }).toFile('public/img/poster-desktop.jpg');
const m = await grab({ w: 390, h: 844, scale: 2, mobile: true });
await sharp(m).webp({ quality: 76 }).toFile('public/img/poster-mobile.webp');
for (const f of ['poster-desktop.webp', 'poster-desktop.jpg', 'poster-mobile.webp']) console.log(f, (fs.statSync('public/img/' + f).size / 1024).toFixed(0) + ' KB');
await browser.close();
