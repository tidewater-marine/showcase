// Tidewater waterfront diorama: scroll builds the seawall, the dock, the covered lift, then redecks the dock.
import { Engine, studioEnvironment, damp, clamp, smooth, lerp } from './core/engine.js';
import * as THREE from 'three';
import { fbmNormal } from './core/textures.js';
import { PlanarReflection } from './core/reflector.js';
import Lenis from 'lenis'; // Lenis alone (no GSAP/ScrollTrigger needed here): ~5 kB gzip instead of ~52 kB
import { buildScene, C } from './build.js';

const TIERS = {
  // dpr cap, shadow map, post stack, planar reflection
  high: { dpr: 1.75, shadow: 2048, ao: true, bloom: true, smaa: true, refl: 0.5 },
  low: { dpr: 1.5, shadow: 1024, post: false, refl: 0 }, // no post stack: cheaper, exact colours, native MSAA
};

// Camera keyframes, one per section (data-step). offX shifts the subject away from the text column (desktop),
// offY lifts it above the text card (mobile).
const KF = [
  { pos: [25, 16, 37], look: [0.5, 0.2, -0.5], offX: -0.2 },     // 0 hero: blueprint over the empty lot
  { pos: [5.5, 3.8, 14], look: [-4, 0.3, 0], offX: -0.22 },     // 1 seawall
  { pos: [13, 8.5, 18], look: [-2, 0.8, 2.6], offX: 0.2 },       // 2 dock
  { pos: [18, 8, 17], look: [4, 2.1, 3.8], offX: -0.2 },         // 3 lift
  { pos: [-4, 11, 14.5], look: [-2.8, 1, 1.3], offX: 0.2 },        // 4 redeck
  { pos: [28, 19, 41], look: [0, 0.4, -1.2], offX: -0.24 },      // 5 heritage
  { pos: [-24, 17, 36], look: [0, 0.4, -1.2], offX: 0 },         // 6 contact
];

export async function start({ tier = 'high' } = {}) {
  const T = TIERS[tier] ?? TIERS.high;
  const root = document.documentElement;
  const Q = new URLSearchParams(location.search);
  const canvas = document.getElementById('gl');
  const engine = new Engine({
    canvas, fov: 30, near: 0.1, far: 300, dpr: T.dpr, background: C.seaIvory, shadows: true,
    post: T.post === false ? false : {},
  });
  if (T.post !== false) await engine.initPost({
      ao: T.ao ? { aoRadius: 1.4, intensity: 1.6, distanceFalloff: 1.0 } : false,
      bloom: T.bloom ? { intensity: 0.25, luminanceThreshold: 1.6 } : false,
      // 'linear' keeps the Sea Ivory clear colour exact so the canvas edge melts into the HTML page.
      tone: 'linear', vignette: false, noise: Q.has('poster') ? false : 0.025, ca: false, smaa: T.smaa,
  });
  const { scene, camera, renderer } = engine;
  scene.environment = studioEnvironment(renderer, {
    top: 0xf4f1ed, bottom: 0x3a3f42, blur: 0.06,
    panels: [{ pos: [0, 7, 3], size: [10, 4], intensity: 2.2, color: 0xfff6ea }, { pos: [-8, 3, 6], size: [4, 6], intensity: 1.2, color: 0xf4f1ed }],
  });
  scene.environmentIntensity = 0.55;

  // Light: low warm sun from the canal side (Gulf evening light), soft sky fill.
  const sun = new THREE.DirectionalLight(0xfff1df, 2.1);
  sun.position.set(14, 18, 12); sun.target.position.set(0, 0, 0); scene.add(sun, sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(T.shadow, T.shadow);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  scene.add(new THREE.HemisphereLight(0xf4f1ed, 0x5a5f5c, 0.75));

  const waterNormal = fbmNormal(renderer, { size: tier === 'high' ? 512 : 256, scale: 4, octaves: 4, strength: 1.0 });
  waterNormal.repeat.set(1.6, 1.6);
  const W = buildScene(scene, { waterNormal });
  // Water keeps its own, dimmer env so it reads as Cool Black, not grey.
  W.M.water.envMap = scene.environment; W.M.water.envMapIntensity = 0.22;
  // Blueprint lines stop at the waterline.
  renderer.localClippingEnabled = true;
  const above = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.04)];
  Object.values(W.ghosts).forEach(g => g.children.forEach(l => (l.material.clippingPlanes = above)));

  let refl = null;
  if (T.refl) {
    refl = new PlanarReflection(renderer, { resolution: T.refl, point: new THREE.Vector3(0, -0.05, 0) });
    refl.hidden.push(W.site.water, ...Object.values(W.ghosts));
    refl.patch(W.M.water, { strength: 0.32, distort: 0.02, f0: 0.04 });
    engine.onResize((w, h, dpr) => refl.setSize(w, h, dpr));
  }

  // ─── Scroll → continuous step value s (0..6) ───
  const sections = [...document.querySelectorAll('[data-step]')];
  let mids = [];
  const measure = () => { mids = sections.map(el => el.offsetTop + el.offsetHeight / 2 - innerHeight / 2); mids[0] = 0; };
  measure(); addEventListener('resize', measure);
  new ResizeObserver(measure).observe(document.body);
  const stepAt = y => {
    if (y <= mids[0]) return 0;
    for (let i = 0; i < mids.length - 1; i++) if (y < mids[i + 1]) return i + (y - mids[i]) / Math.max(1, mids[i + 1] - mids[i]);
    return mids.length - 1;
  };
  const lenis = new Lenis({ lerp: 0.09, smoothWheel: true, autoRaf: true });
  window.__lenis = lenis;
  document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const el = a.hash === '#top' ? 0 : document.querySelector(a.hash);
    if (el === null) return; e.preventDefault(); lenis.scrollTo(el, { duration: 1.6 });
  }));

  // ─── Pointer parallax (desktop only) ───
  let px = 0, py = 0, spx = 0, spy = 0;
  if (!matchMedia('(pointer: coarse)').matches) addEventListener('pointermove', e => { px = e.clientX / innerWidth * 2 - 1; py = e.clientY / innerHeight * 2 - 1; }, { passive: true });

  // ─── Build state ───
  const { seawall: SW, dock: DK, lift: LF, ghosts, DECK_Y } = W;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), e = new THREE.Euler();
  const sage = new THREE.Color(C.fieldSage), boardCol = [];
  for (let i = 0; i < DK.boards.length; i++) { const c = new THREE.Color(); DK.inst.getColorAt(i, c); boardCol.push(c); }
  const tmpC = new THREE.Color();
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const seg = (p, a, b) => clamp((p - a) / (b - a), 0, 1);

  function applyBuild(s, time) {
    const gb = lerp(0.28, 0.13, smooth(0.1, 0.8, s)); // blueprint lines recede once building starts
    const p1 = smooth(0.15, 0.95, s), p2 = smooth(1.15, 1.95, s), p3 = smooth(2.15, 2.95, s), p4 = smooth(3.5, 4.5, s);
    // Seawall: panels rise left→right, bank erodes away, cap pours along the wall.
    const n = SW.panels.length;
    SW.panels.forEach((p, i) => { const t = ease(seg(p1, i / n * 0.55, i / n * 0.55 + 0.25)); p.position.y = lerp(-2.9, 0, t); p.visible = t > 0.001; });
    W.site.bank.scale.y = 1 - ease(seg(p1, 0.3, 0.8)) * 0.999; W.site.bank.visible = W.site.bank.scale.y > 0.01;
    const cp = ease(seg(p1, 0.62, 1)); SW.cap.scale.x = Math.max(0.0001, cp); SW.cap.visible = cp > 0.001;
    ghosts.seawall.children.forEach(l => (l.material.opacity = 0.28 * (1 - ease(seg(p1, 0.5, 1)))));
    // Dock: pilings drop in, stringers appear, boards land in order.
    DK.pilings.forEach((p, i) => { const t = ease(seg(p2, i / DK.pilings.length * 0.3, i / DK.pilings.length * 0.3 + 0.12)); p.position.y = lerp(7, 0, t); p.visible = t > 0.001; });
    DK.joists.forEach((j, i) => { const t = ease(seg(p2, 0.3 + i * 0.04, 0.42 + i * 0.04)); j.scale.set(1, Math.max(t, 0.001), 1); j.visible = t > 0.001; });
    // Lift: pilings, beams, canopy, then the boat comes up out of the canal.
    LF.pilings.forEach((p, i) => { const t = ease(seg(p3, i * 0.05, i * 0.05 + 0.18)); p.position.y = lerp(8, 0, t); p.visible = t > 0.001; });
    LF.beams.forEach((b, i) => { const t = ease(seg(p3, 0.28 + i * 0.05, 0.42 + i * 0.05)); b.scale.x = Math.max(t, 0.001); b.visible = t > 0.001; });
    const ct = ease(seg(p3, 0.42, 0.66)); LF.canopy.scale.set(Math.max(ct, 0.001), 1, 1); LF.canopy.position.y = 4.55 + (1 - ct) * 1.2; LF.canopy.visible = ct > 0.001;
    const bt = ease(seg(p3, 0.6, 1));
    LF.cradle.position.y = lerp(-0.6, LF.CRADLE_UP, bt); LF.cradle.visible = p3 > 0.3;
    LF.boat.position.y = lerp(-1.6, LF.BOAT_UP, bt) + (1 - bt) * Math.sin(time * 1.3) * 0.03;
    LF.boat.visible = p3 > 0.5;
    LF.cables.forEach(c => { const top = 3.85, bot = LF.cradle.position.y + 0.05; c.visible = LF.cradle.visible && p3 > 0.3; c.position.set(c.userData.x, (top + bot) / 2, c.userData.z); c.scale.y = Math.max(0.01, top - bot); });
    ghosts.dock.children.forEach(l => (l.material.opacity = gb * (1 - ease(seg(p2, 0.6, 1)))));
    ghosts.lift.children.forEach(l => (l.material.opacity = gb * (1 - ease(seg(p3, 0.7, 1)))));
    // Boards: placed during p2; during p4 a redecking wave lifts each board, flips it and sets a fresh one.
    DK.boards.forEach(b => {
      const tp = ease(seg(p2, 0.42 + b.order * 0.5, 0.5 + b.order * 0.5));
      const w = seg(p4, b.order * 0.75, b.order * 0.75 + 0.25), lift = Math.sin(w * Math.PI);
      v.set(b.x, DECK_Y + (1 - tp) * 2.2 + lift * 0.55, b.z);
      e.set(b.axis === 'z' ? 0 : w * Math.PI, 0, b.axis === 'z' ? w * Math.PI : 0);
      q.setFromEuler(e);
      const show = tp > 0.001;
      sc.set(b.axis === 'z' ? 0.14 : b.len, show ? 1 : 0.0001, b.axis === 'z' ? b.len : 0.14).multiplyScalar(show ? 1 : 0.0001);
      DK.inst.setMatrixAt(b.i, m4.compose(v, q, sc));
      DK.inst.setColorAt(b.i, tmpC.copy(boardCol[b.i]).lerp(sage, lift * 0.85));
    });
    DK.inst.instanceMatrix.needsUpdate = true; DK.inst.instanceColor.needsUpdate = true;
    ghosts.seawall.visible = p1 < 1; ghosts.dock.visible = p2 < 1; ghosts.lift.visible = p3 < 1;
  }

  // ─── Camera ───
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tPos = new THREE.Vector3(), tLook = new THREE.Vector3();
  let offX = KF[0].offX, sSm = 0, first = true;
  const isMobile = () => innerWidth < 860;
  function cameraFor(s, out1, out2) {
    const i = Math.min(KF.length - 2, Math.floor(s)), f = ease(clamp(s - i, 0, 1));
    const a = KF[i], b = KF[i + 1];
    out1.set(...a.pos).lerp(v.set(...b.pos), f); out2.set(...a.look).lerp(v.set(...b.look), f);
    return lerp(a.offX, b.offX, f);
  }

  const fixedStep = Q.has('step') ? +Q.get('step') : null;
  // QA / cover-art params (query string only, no effect on the normal page): build = build progress independent of the camera,
  // dist = camera distance multiplier, lift = mobile subject lift (default 0.22 of the viewport height).
  const fixedBuild = Q.has('build') ? +Q.get('build') : null;
  const camDist = Q.has('dist') ? +Q.get('dist') : 1;
  const liftMob = Q.has('lift') ? +Q.get('lift') : 0.22;
  engine.onTick((dt, t) => {
    const target = fixedStep ?? stepAt(scrollY);
    const snap = first || Q.has('snap'); // ?snap = no easing (QA screenshots on slow software GL)
    sSm = snap ? target : damp(sSm, target, 4.5, dt);
    applyBuild(fixedBuild ?? sSm, t);
    const ox = cameraFor(sSm, tPos, tLook);
    // Portrait screens: pull the camera back along its view line so the diorama fits the width.
    if (isMobile()) tPos.sub(tLook).multiplyScalar(clamp(0.95 / (innerWidth / innerHeight), 1.15, 2.3)).add(tLook);
    spx = damp(spx, px, 2.5, dt); spy = damp(spy, py, 2.5, dt);
    if (camDist !== 1) tPos.sub(tLook).multiplyScalar(camDist).add(tLook);
    tPos.x += spx * 0.9; tPos.y -= spy * 0.5;
    if (snap) { camPos.copy(tPos); camLook.copy(tLook); offX = ox; first = false; }
    camPos.x = damp(camPos.x, tPos.x, 3, dt); camPos.y = damp(camPos.y, tPos.y, 3, dt); camPos.z = damp(camPos.z, tPos.z, 3, dt);
    camLook.x = damp(camLook.x, tLook.x, 3, dt); camLook.y = damp(camLook.y, tLook.y, 3, dt); camLook.z = damp(camLook.z, tLook.z, 3, dt);
    offX = damp(offX, ox, 3, dt);
    camera.position.copy(camPos); camera.lookAt(camLook);
    const { w, h } = engine.size;
    const mob = isMobile();
    // Mobile: pull back a little and lift the subject into the top half, above the text card.
    camera.fov = mob ? 34 : 30;
    if (mob) camera.setViewOffset(w, h, 0, h * liftMob, w, h); else camera.setViewOffset(w, h, offX * w, 0, w, h);
    camera.updateProjectionMatrix();
    // Water drift.
    W.M.water.normalMap && W.M.water.normalMap.offset.set(t * 0.012, t * 0.007);
    refl?.update(scene, camera);
  });

  // ─── Runtime quality guard: drop DPR, then AO, then fall back to the poster if the device can't keep up ───
  let frames = 0, acc = 0, strikes = 0;
  engine.onAfterRender(dt => {
    frames++; acc += dt;
    if (acc < 2.5) return;
    const fps = frames / acc; frames = 0; acc = 0;
    window.__fps = Math.round(fps);
    if (Q.has('noguard') || fps >= 32) return;
    strikes++;
    if (engine.maxDpr > 1) { engine.maxDpr = Math.max(1, engine.maxDpr - 0.5); engine.resize(); }
    else if (engine.post?.ao && engine.post.ao.enabled !== false) { engine.post.ao.enabled = false; }
    else if (strikes > 5 && fps < 14) { engine.running = false; root.classList.remove('gl-ready'); root.classList.add('no-gl'); }
  });

  // Pause rendering when the canvas is fully covered by the contact section / footer.
  const contact = document.querySelector('#contact');
  new IntersectionObserver(([en]) => { engine.paused = en.intersectionRatio > 0.98 && en.boundingClientRect.top <= 0; }, { threshold: [0, 0.98, 1] }).observe(contact);

  renderer.compile(scene, camera);
  engine.start();
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('gl-ready')));
  window.__tw = { engine, scene, W, setStep: v => (sSm = v) };
}
