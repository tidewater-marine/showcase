// Boot: decide a quality tier, keep the HTML page fully usable, and only then lazy-load the 3D scene.
// The page is complete without JS/WebGL: real headings, services and contact are in index.html and the
// poster image stands in for the canvas.
const root = document.documentElement;
const Q = new URLSearchParams(location.search);
document.getElementById('yr').textContent = new Date().getFullYear();

function webgl2() {
  try { const c = document.createElement('canvas'); return !!c.getContext('webgl2', { failIfMajorPerformanceCaveat: false }); }
  catch { return false; }
}

export function pickTier() {
  if (Q.get('gl') === '0') return 'static';
  const forced = Q.get('tier');
  if (forced) return forced;
  if (!webgl2()) return 'static';
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 'static';
  if (navigator.connection?.saveData) return 'static';
  const mobile = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
  const mem = navigator.deviceMemory ?? 8, cores = navigator.hardwareConcurrency ?? 8;
  if (mem <= 2 || cores <= 2) return 'static';
  if (mobile || mem <= 4 || cores <= 4) return 'low';
  return 'high';
}

if (Q.has('poster')) root.classList.add('poster-mode');
const tier = pickTier();
window.__tier = tier;
root.dataset.tier = tier;

// Nav turns solid once past the hero; section links highlight.
const nav = document.querySelector('.nav');
const links = [...document.querySelectorAll('.links a')];
const onScroll = () => {
  nav.classList.toggle('solid', scrollY > innerHeight * 0.6);
  const mid = scrollY + innerHeight / 2;
  links.forEach(a => { const s = document.querySelector(a.hash); a.classList.toggle('on', !!s && s.offsetTop <= mid && s.offsetTop + s.offsetHeight > mid); });
};
addEventListener('scroll', onScroll, { passive: true }); onScroll();

if (tier === 'static') {
  root.classList.add('no-gl');
} else {
  // Load three.js only after first paint so text and poster are on screen immediately (LCP/SEO).
  const go = () => import('./scene.js').then(m => m.start({ tier })).catch(err => {
    console.warn('3D disabled:', err);
    root.classList.add('no-gl');
  });
  const idle = window.requestIdleCallback ?? (f => setTimeout(f, 200));
  if (document.readyState === 'complete') idle(go); else addEventListener('load', () => idle(go), { once: true });
}
