// QA screenshots at every section centre, desktop 1440x900 and mobile 390x844.
//   node scripts/shots.mjs [url] [outDir]     (dev or preview server must be running)
// Uses system Chrome + SwiftShader so it works on a GPU-less box; ?snap disables easing so frames are final.
import { chromium } from 'playwright';
import fs from 'node:fs';
const url = process.argv[2] ?? 'http://127.0.0.1:5195/';
const out = process.argv[3] ?? '../review';
const exe = ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const names = ['0-hero', '1-seawalls', '2-seawall-repair', '3-docks', '4-lifts', '5-heritage', '6-contact'];
for (const [label, vp] of [['desktop', { width: 1440, height: 900, scale: 1, mobile: false }], ['mobile', { width: 390, height: 844, scale: 2, mobile: true }]]) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.scale, isMobile: vp.mobile, hasTouch: vp.mobile });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await page.goto(url + (url.includes('?') ? '&' : '?') + 'snap&noguard', { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.classList.contains('gl-ready') || document.documentElement.classList.contains('no-gl'), null, { timeout: 120000 });
  await page.waitForTimeout(3000);
  for (let i = 0; i < names.length; i++) {
    await page.evaluate(i => {
      const el = document.querySelectorAll('[data-step]')[i];
      // Mobile cards sit low in tall sections: frame the section's lower-middle so the card and the scene are both in view.
      const mob = innerWidth < 860 && i > 0 && i < 6;
      const y = i === 0 ? 0 : el.offsetTop + el.offsetHeight * (mob ? 0.62 : 0.5) - innerHeight / 2;
      window.__lenis ? window.__lenis.scrollTo(y, { immediate: true }) : scrollTo(0, y);
    }, i);
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `${out}/${label}-${names[i]}.png` });
  }
  console.log(label, 'tier', await page.evaluate(() => window.__tier), errs.length ? errs.slice(0, 5) : 'no errors');
  await ctx.close();
}
await browser.close();
