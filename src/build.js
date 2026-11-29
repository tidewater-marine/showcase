// Procedural Tidewater waterfront: canal lot, vinyl seawall, dock, covered boat lift, boat.
// White-model architectural look: Sea Ivory massing, Cool Black water and steel, Field Sage only as a small accent.
// 1 unit = 1 metre. Land is z < 0, the canal is z > 0, water surface at y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const C = { coolBlack: 0x0f1a23, seaIvory: 0xf4f1ed, fieldSage: 0x5e6b52 };

export const LOT = { x0: -10, x1: 10, zBack: -11, zFront: 9.5, land: 0.85, base: -2.2 };
const DECK_Y = 1.12;

export function materials() {
  const ivory = new THREE.MeshStandardMaterial({ color: C.seaIvory, roughness: 0.88, metalness: 0 });
  return {
    ivory,
    plinth: new THREE.MeshStandardMaterial({ color: C.seaIvory, roughness: 0.95 }),
    vinyl: new THREE.MeshStandardMaterial({ color: C.seaIvory, roughness: 0.45 }),
    cap: new THREE.MeshStandardMaterial({ color: C.seaIvory, roughness: 0.98 }),
    deck: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), // tinted per board via instanceColor
    steel: new THREE.MeshStandardMaterial({ color: C.coolBlack, roughness: 0.42, metalness: 0.35 }),
    piling: new THREE.MeshStandardMaterial({ color: C.coolBlack, roughness: 0.7 }),
    glass: new THREE.MeshStandardMaterial({ color: C.coolBlack, roughness: 0.12, metalness: 0.2 }),
    sage: new THREE.MeshStandardMaterial({ color: C.fieldSage, roughness: 0.9 }),
    canopy: new THREE.MeshStandardMaterial({ color: C.seaIvory, roughness: 0.7, side: THREE.DoubleSide }),
    hull: new THREE.MeshStandardMaterial({ color: C.seaIvory, roughness: 0.28 }),
    water: new THREE.MeshStandardMaterial({ color: C.coolBlack, roughness: 0.16, metalness: 0.0, envMapIntensity: 0.4 }),
    waterSide: new THREE.MeshStandardMaterial({ color: C.coolBlack, roughness: 0.6, transparent: true, opacity: 0.94 }),
    ghost: new THREE.LineBasicMaterial({ color: C.coolBlack, transparent: true, opacity: 0.28, depthWrite: false }),
  };
}

const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
const shadow = (o, cast = true, receive = true) => { o.traverse(c => { if (c.isMesh) { c.castShadow = cast; c.receiveShadow = receive; } }); return o; };
function ghostOf(obj, mat) {
  // Blueprint linework for a component, shown before it is built.
  const g = new THREE.Group();
  obj.updateMatrixWorld(true);
  obj.traverse(c => {
    if (!c.isMesh || c.userData.noGhost) return;
    const geo = c.isInstancedMesh ? null : new THREE.EdgesGeometry(c.geometry, 25);
    if (geo) { const l = new THREE.LineSegments(geo, mat); l.matrixAutoUpdate = false; l.matrix.copy(c.matrixWorld); g.add(l); }
  });
  return g;
}

/** The plinth: land block, canal block and its water. */
function site(M, tex) {
  const g = new THREE.Group();
  const { x0, x1, zBack, zFront, land, base } = LOT;
  const W = x1 - x0;
  // Land: back of lot to the seawall line (z = 0); the front 0.6 m is the eroded bank before the wall.
  g.add(shadow(box(W, land - base, -zBack - 0.6, M.plinth, 0, (land + base) / 2, (zBack - 0.6) / 2)));
  // Canal bed + side walls of the model (cut section), slightly lower.
  g.add(shadow(box(W, 0.5, zFront + 0.6, M.plinth, 0, base + 0.25, (zFront - 0.6) / 2)));
  const sideH = -0.05 - (base + 0.5);
  for (const sx of [x0 + 0.001, x1 - 0.001]) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(zFront + 0.6, sideH), M.waterSide);
    s.position.set(sx, base + 0.5 + sideH / 2, (zFront - 0.6) / 2); s.rotation.y = sx < 0 ? -Math.PI / 2 : Math.PI / 2; g.add(s);
  }
  const front = new THREE.Mesh(new THREE.PlaneGeometry(W, sideH), M.waterSide);
  front.position.set(0, base + 0.5 + sideH / 2, zFront - 0.001); g.add(front);
  // Water surface.
  const water = new THREE.Mesh(new THREE.PlaneGeometry(W, zFront + 0.6, 1, 1), M.water);
  water.rotation.x = -Math.PI / 2; water.position.set(0, -0.05, (zFront - 0.6) / 2);
  water.receiveShadow = true; water.userData.noGhost = true;
  g.add(water);
  // Eroded bank (natural shoreline) — shrinks away as the seawall rises.
  const bankShape = new THREE.Shape([new THREE.Vector2(-0.6, land), new THREE.Vector2(0.9, -0.3), new THREE.Vector2(-0.6, -0.3)]);
  const bankGeo = new THREE.ExtrudeGeometry(bankShape, { depth: W, bevelEnabled: false });
  bankGeo.rotateY(Math.PI / 2); bankGeo.translate(x0, 0, 0);
  const bank = shadow(new THREE.Mesh(bankGeo, M.plinth));
  g.add(bank);
  return { group: g, water, bank };
}

/** House massing at the back of the lot: two offset volumes with Cool Black glazing. */
function house(M) {
  const g = new THREE.Group();
  const L = LOT.land;
  g.add(box(11, 0.35, 6.4, M.ivory, -1.2, L + 0.175, -7.4));           // terrace slab
  g.add(box(8.6, 2.7, 4.6, M.ivory, -2.4, L + 0.35 + 1.35, -8.1));     // ground volume
  g.add(box(6.2, 2.3, 4.2, M.ivory, 0.2, L + 0.35 + 2.7 + 1.15, -8.9)); // upper volume, cantilevered
  g.add(box(6.6, 0.12, 4.6, M.ivory, 0.2, L + 0.35 + 5.06, -8.9));     // roof lip
  g.add(box(7.6, 2.0, 0.06, M.glass, -2.4, L + 0.35 + 1.15, -5.78));   // glazing
  g.add(box(5.4, 1.5, 0.06, M.glass, 0.2, L + 0.35 + 3.85, -6.78));
  // Pool as a Cool Black inset with an ivory coping.
  g.add(box(5.2, 0.06, 1.8, M.glass, -2.6, L + 0.36, -4.6));
  // Sage accent kept small: a clipped hedge line along the side boundary and two low shrubs.
  g.add(box(0.7, 0.55, 8.5, M.sage, 8.9, L + 0.275, -5.6));
  for (const [x, z, r] of [[5.6, -3.4, 0.55], [6.5, -2.9, 0.42]]) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), M.sage); sh.position.set(x, L + r * 0.7, z); sh.scale.y = 0.75; g.add(sh);
  }
  return shadow(g);
}

/** Vinyl seawall: corrugated sheet-pile panels plus a poured concrete cap. */
function seawall(M) {
  const g = new THREE.Group();
  const { x0, x1 } = LOT;
  const panelW = 1.0, top = LOT.land + 0.05, bottom = -1.8, n = Math.round((x1 - x0) / panelW);
  // Corrugation profile (trapezoidal sheet pile) extruded vertically.
  const sh = new THREE.Shape();
  const a = 0.12, t = 0.035;
  sh.moveTo(0, 0); sh.lineTo(0.22, 0); sh.lineTo(0.3, a); sh.lineTo(0.7, a); sh.lineTo(0.78, 0); sh.lineTo(1.0, 0);
  sh.lineTo(1.0, t); sh.lineTo(0.78 - 0.01, t); sh.lineTo(0.7 - 0.01, a + t); sh.lineTo(0.3 + 0.01, a + t); sh.lineTo(0.22 + 0.01, t); sh.lineTo(0, t); sh.closePath();
  const pg = new THREE.ExtrudeGeometry(sh, { depth: top - bottom, bevelEnabled: false });
  pg.rotateX(-Math.PI / 2); // extrude along +y
  pg.translate(0, bottom, 0.02);
  const panels = [];
  for (let i = 0; i < n; i++) {
    const p = new THREE.Mesh(pg, M.vinyl);
    p.position.x = x0 + i * panelW; p.userData.baseY = 0;
    shadow(p); g.add(p); panels.push(p);
  }
  const cap = shadow(box(x1 - x0, 0.3, 0.62, M.cap, 0, top + 0.13, 0.06));
  cap.geometry.translate((x1 - x0) / 2, 0, 0); cap.position.x = x0; // scale.x grows left to right
  g.add(cap);
  // Seawall Repair chapter: a run of panels that leans out, is set plumb with replacement vinyl, then re-capped.
  // Own materials so only this run takes the sage highlight.
  const REPAIR = [3, 4, 5, 6];
  const repairMat = M.vinyl.clone(), patchMat = M.cap.clone();
  REPAIR.forEach(i => (panels[i].material = repairMat));
  const rx0 = x0 + REPAIR[0] * panelW, rw = REPAIR.length * panelW;
  const patch = shadow(box(rw + 0.04, 0.33, 0.66, patchMat, 0, top + 0.13, 0.06));
  patch.geometry.translate(rw / 2, 0, 0); patch.position.x = rx0 - 0.02; patch.userData.noGhost = true;
  g.add(patch);
  return { group: g, panels, cap, repair: { idx: REPAIR, mat: repairMat, patch, patchMat, bottom } };
}

/** Dock: marginal dock along the wall + finger pier, on Cool Black pilings, with instanced deck boards. */
function dock(M) {
  const g = new THREE.Group();
  const pilings = [], joists = [];
  const pGeo = new THREE.CylinderGeometry(0.13, 0.13, 3.6, 14); pGeo.translate(0, -0.6, 0);
  const addPile = (x, z) => { const p = shadow(new THREE.Mesh(pGeo, M.piling)); p.position.set(x, 0, z); g.add(p); pilings.push(p); };
  // Marginal dock: x -7..1.4, z 0.4..2.2
  for (let x = -7; x <= 1.01; x += 2) { addPile(x, 0.55); addPile(x, 2.15); }
  // Finger pier: x 0..1.5, z 2.2..8
  for (let z = 4.2; z <= 8.01; z += 1.9) { addPile(0.05, z); addPile(1.45, z); }
  // Framing (stringers)
  const jm = M.ivory;
  joists.push(box(8.4, 0.22, 0.12, jm, -2.8, DECK_Y - 0.17, 0.62), box(8.4, 0.22, 0.12, jm, -2.8, DECK_Y - 0.17, 2.12));
  joists.push(box(0.12, 0.22, 6.0, jm, 0.1, DECK_Y - 0.17, 5.1), box(0.12, 0.22, 6.0, jm, 1.4, DECK_Y - 0.17, 5.1));
  joists.forEach(j => { shadow(j); g.add(j); });
  // Boards: marginal boards run along z (stacked along x); finger boards run along x (stacked along z).
  const bw = 0.14, gap = 0.012, boards = [];
  for (let x = -7.0; x <= 1.4 - bw; x += bw + gap) boards.push({ x: x + bw / 2, z: 1.35, len: 1.9, axis: 'z' });
  for (let z = 2.35; z <= 8.1; z += bw + gap) boards.push({ x: 0.75, z: z + bw / 2, len: 1.6, axis: 'x' });
  const bGeo = new THREE.BoxGeometry(1, 0.04, 1);
  const inst = new THREE.InstancedMesh(bGeo, M.deck, boards.length);
  inst.castShadow = inst.receiveShadow = true;
  inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const col = new THREE.Color();
  boards.forEach((b, i) => { b.i = i; b.order = b.axis === 'z' ? (b.x + 7) / 8.4 * 0.58 : 0.58 + (b.z - 2.35) / 5.8 * 0.42; inst.setColorAt(i, col.set(C.seaIvory).multiplyScalar(0.96 + ((i * 7919) % 10) / 250)); });
  g.add(inst);
  // Ghost boards for the blueprint (merged outline of the deck footprint).
  const footprint = mergeGeometries([new THREE.BoxGeometry(8.4, 0.04, 1.9).translate(-2.8, DECK_Y, 1.35), new THREE.BoxGeometry(1.6, 0.04, 5.8).translate(0.75, DECK_Y, 5.25)]);
  const fp = new THREE.Mesh(footprint, M.deck); fp.visible = false; fp.userData.ghostOnly = true; g.add(fp);
  return { group: g, pilings, joists, boards, inst };
}

/** Procedural centre-console hull. Faces +x (bow), length ~7.4 m, beam ~2.5 m. */
function boat(M) {
  const g = new THREE.Group();
  const L = 7.4, B = 1.25, N = 28;
  const sect = t => { // t: 0 stern .. 1 bow
    const w = t < 0.55 ? B : B * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.55) / 0.45, 2)));
    const sheer = 1.05 + Math.pow(t, 3) * 0.35;
    const keel = -0.42 + Math.pow(t, 2.4) * 0.55;
    return [[0, keel], [w * 0.92, -0.12 + t * 0.2], [w, sheer]];
  };
  const pos = [], idx = [];
  const ring = 5; // keel, chine R, gunwale R, gunwale L, chine L  (built per section)
  for (let i = 0; i <= N; i++) {
    const t = i / N, x = -L / 2 + t * L, s = sect(t);
    pos.push(x, s[0][1], 0, x, s[1][1], s[1][0], x, s[2][1], s[2][0], x, s[2][1], -s[2][0], x, s[1][1], -s[1][0]);
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < ring; k++) {
    if (k === 2) continue; // open deck between gunwales (filled separately)
    const a = i * ring + k, b = i * ring + (k + 1) % ring, c = a + ring, d = b + ring;
    idx.push(a, c, b, b, c, d);
  }
  // transom
  idx.push(0, 1, 2, 0, 2, 3, 0, 3, 4);
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hg.setIndex(idx); hg.computeVertexNormals();
  const hull = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ color: C.seaIvory, roughness: 0.28, side: THREE.DoubleSide }));
  g.add(hull);
  // Deck, boot stripe, console, T-free bimini-less clean look, twin outboards.
  g.add(box(L * 0.8, 0.06, B * 1.7, M.ivory, -0.35, 0.95, 0));
  const stripe = box(L * 0.92, 0.07, B * 2.02, M.steel, -0.2, 0.62, 0); stripe.userData.noGhost = true; g.add(stripe);
  g.add(box(1.0, 1.0, 0.95, M.hull, -0.2, 1.45, 0));
  g.add(box(0.06, 0.45, 0.9, M.glass, 0.32, 2.05, 0).rotateZ(-0.35));
  for (const z of [-0.38, 0.38]) g.add(box(0.5, 1.1, 0.42, M.steel, -L / 2 - 0.25, 0.7, z));
  return shadow(g);
}

/** Covered boat lift: four pilings, two beams, cradle bunks, cables, pitched canopy. */
function lift(M) {
  const g = new THREE.Group();
  const cx = 4.7, cz = 4.6, hx = 1.85, hz = 3.9; // centre and half-extents (boat lies along z)
  const pilings = [], beams = [], cables = [];
  const pGeo = new THREE.CylinderGeometry(0.17, 0.17, 6.6, 14); pGeo.translate(0, 0.9, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const p = shadow(new THREE.Mesh(pGeo, M.piling)); p.position.set(cx + sx * hx, 0, cz + sz * hz * 0.82); g.add(p); pilings.push(p);
  }
  for (const sz of [-1, 1]) { const b = shadow(box(hx * 2 + 0.6, 0.32, 0.22, M.steel, cx, 4.0, cz + sz * hz * 0.82)); g.add(b); beams.push(b); }
  // Cradle (bunks + cross arms) — moves with the boat.
  const cradle = new THREE.Group();
  for (const sz of [-1, 1]) cradle.add(box(hx * 2 - 0.1, 0.14, 0.18, M.steel, 0, 0, sz * hz * 0.82));
  for (const sx of [-0.55, 0.55]) cradle.add(box(0.2, 0.18, hz * 1.45, M.steel, sx, 0.15, 0));
  cradle.position.set(cx, -0.6, cz); shadow(cradle); g.add(cradle);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 6), M.steel);
    c.userData = { x: cx + sx * (hx - 0.12), z: cz + sz * hz * 0.82, noGhost: true }; g.add(c); cables.push(c);
  }
  // Canopy: frame + pitched fabric roof along z.
  const canopy = new THREE.Group();
  const roofW = hx * 2 + 0.9, roofL = hz * 2 + 0.6, rise = 0.55;
  const rs = new THREE.Shape([new THREE.Vector2(-roofW / 2, 0), new THREE.Vector2(0, rise), new THREE.Vector2(roofW / 2, 0), new THREE.Vector2(roofW / 2, 0.04), new THREE.Vector2(0, rise + 0.04), new THREE.Vector2(-roofW / 2, 0.04)]);
  const roofGeo = new THREE.ExtrudeGeometry(rs, { depth: roofL, bevelEnabled: false }); roofGeo.translate(0, 0, -roofL / 2);
  canopy.add(new THREE.Mesh(roofGeo, M.canopy));
  for (const sx of [-1, 1]) canopy.add(box(0.08, 0.08, roofL, M.steel, sx * roofW / 2, -0.02, 0));
  canopy.position.set(cx, 4.55, cz); shadow(canopy); g.add(canopy);
  const b = boat(M); b.rotation.y = -Math.PI / 2; b.scale.setScalar(0.92); g.add(b);
  b.position.set(cx, -1.4, cz + 0.1);
  const CRADLE_UP = 1.0, BOAT_UP = 1.0 + 0.24 + 0.42 * 0.92;
  return { group: g, pilings, beams, cradle, cables, canopy, boat: b, cx, cz, CRADLE_UP, BOAT_UP };
}

export function buildScene(scene, tex) {
  const M = materials();
  if (tex?.waterNormal) { M.water.normalMap = tex.waterNormal; M.water.normalScale.set(0.12, 0.12); }
  const s = site(M, tex), h = house(M), w = seawall(M), d = dock(M), l = lift(M);
  scene.add(s.group, h, w.group, d.group, l.group);
  // Blueprint linework for everything that gets built.
  l.boat.position.y = l.BOAT_UP; l.cradle.position.y = l.CRADLE_UP; // ghost the lift in its raised pose
  const ghosts = {
    seawall: ghostOf(w.group, M.ghost.clone()),
    dock: ghostOf(d.group, M.ghost.clone()),
    lift: ghostOf(l.group, M.ghost.clone()),
  };
  d.group.children.forEach(c => { if (c.userData.ghostOnly) c.removeFromParent(); });
  Object.values(ghosts).forEach(gh => scene.add(gh));
  return { M, site: s, house: h, seawall: w, dock: d, lift: l, ghosts, DECK_Y };
}
