// The yard. Stage 2: refined equipment, lattice steel, insulators with sheds, textured ground.
// All sizes in metres; +x east, -z north. Layout is assumed (see the plan); shapes follow the photos.
import * as THREE from 'three';
import { Instancer, unitGeos, catenary, comp, pickBox, label, V, buildTrees, orchardTrees } from './kit.js';
import { makeTextures, facade, groundMaterial, siteSigns, pileTextures, fieldTextures, worldMapped } from './textures.js';

export const L = {
  fence: { x0: -120, x1: 120, z0: -85, z1: 90, h: 2.5, gate: [-52, -44], site: [18, 26] }, // site: chain-link construction gate in the south fence (video; position assumed)
  b400: { ph: [66, 72, 78], zG: 84, zLT: 80.5, zCVT: 75, zSA: 71, zDS: 64, zCT: 55, zCB: 47, zG2: 40, colX: [58.5, 85.5] },
  tB: { x: 72, z: 140, arm: 12, h: 36 },
  bank: { xs: [30, 48, 66, 84], zc: 18, walls: [39, 57, 75] },
  at330: { ph: [43, 48, 53], zG: 4, zCT: -3, zCB: -9 },
  bus: { z1: [-21, -26, -31], z2: [-36, -41, -46], h: 11, x0: -62, x1: 100, gx: [-62, -7.5, 38, 100], cols: [-17, -33.5, -50] },
  north: { zCB: -54, zCT: -60, zDS: -66, zCVT: -71, zSA: -75, zG: -79, zT: -125 },
  lines330: [
    { id: 'lineC', xc: 80, name: 'Line C bay · to CERS Moldovenească', far: V(300, 0, -230) },
    { id: 'lineD', xc: 28, name: 'Line D bay · to Strășeni (circuit 1)', far: V(10, 0, -360) },
    { id: 'lineE', xc: -20, name: 'Line E bay · to Strășeni (circuit 2)', far: V(-150, 0, -330) },
  ],
  coupler: { xc: 5, ph: [0, 5, 10] },
  tr: { xc: -45, zc: 16, zCT: 3, zCB: -9 },
  b110: { busX: [-80, -83, -86], h: 7.5, portals: [2, 36, 70], inc: [13.8, 16, 18.2], feeders: [24, 44, 60], xCB: -95, xCT: -100, xDS: -105, xG: -112 },
  building: { x0: -112, x1: -80, z0: -74, z1: -60, h: 4.6 },
  masts: [[10, 30], [100, 60], [-60, 30], [-30, -66], [60, -68], [-100, -20]],
  road: { x: -150, rot: 0.1 },
  flood: [94, 2], cportal: { x: 110, z: [-45, -33, -21] }, oldPortal: { x: -56, z: [8, 24] },
  // cable trenches: every bay's cables run in these to the control building
  trenches: [[[-84, -57.5], [-84, -60]], [[-80, -57.5], [92, -57.5]], [[-70, -57.5], [-70, 31]], [[-70, 31], [-100, 31]], [[-70, -18.5], [95, -18.5]], [[95, -18.5], [95, 51]], [[95, 51], [62, 51]]],
  kiosks: { k400: [88, 52.4], kbank: [93.2, 28], kat: [57, -19.9], ktr: [-36, -19.9], kcpl: [14, -19.9], klineC: [89, -58.9], klineD: [37, -58.9], klineE: [-11, -58.9], k110: [-95, 32.4] },
  // farm fields around the site, from the satellite view (late autumn): [x0, z0, x1, z1, texture]. Kept clear of the road, the yard and the city.
  fields: [[-140, -420, 40, -135, 'ploughedX'], [48, -420, 250, -135, 'stubbleZ'], [140, 120, 420, 420, 'wheatX'], [-140, 130, 60, 420, 'ploughedZ'], [-300, -420, -210, -25, 'ploughedZ'], [-300, 95, -160, 420, 'stubbleX']],
  orchard: [144, -120, 416, 110],
  roads: [[-120, -48, -66, -48, 5], [-66, -48, -66, -13.5, 5], [-66, -13.5, 104, -13.5, 4], [100, -13.5, 100, 30, 4], [100, 8, 22, 8, 4], [-96, -48, -96, -60, 4]],
};
export const SUN_DIR = new THREE.Vector3(-.92, .16, .36).normalize();

export function buildWorld(scene, opts = {}) {
  const T = makeTextures(opts.mobile), PT = pileTextures(), SG = siteSigns();
  const I = new Instancer(); unitGeos(I);
  const M = (c, r = .8, m = 0, x = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: r, metalness: m }, x));
  const steel = M(0xb9c0c6, .42, .62);
  I.mat('steel', steel).mat('steel2', M(0x9ca4ab, .5, .55)).mat('ins', M(0x2b2e33, .5)).mat('glass', M(0x6f8a86, .25, .1, { transparent: true, opacity: .9 }))
    .mat('head', M(0xa2a8ae, .38, .7)).mat('cab', M(0xb3b6b3, .55, .3, { map: T.paint }))
    .mat('tank', M(0x9ea6ac, .5, .35, { map: T.paint })).mat('rad', M(0x7c8389, .55, .4)).mat('conc', M(0xc6c3bb, .95, 0, { map: T.concrete }))
    .mat('wall', M(0xa2a6a9, .95, 0, { map: T.concrete })).mat('bld', M(0xe2ded5, .9, 0, { map: T.concrete })).mat('glassw', M(0x2c3a46, .15, .4))
    .mat('roof', M(0xffffff, .9)).mat('dishW', M(0xeeeeea, .55, 0, { side: THREE.DoubleSide })).mat('red', M(0xc0392b, .55)).mat('white', M(0xf0efea, .6, 0, { map: T.paint })).mat('dirt', M(0xffffff, 1, 0, { map: PT.soil })).mat('rubble', M(0xffffff, 1, 0, { map: PT.rubble })).mat('brickT', M(0xffffff, .95, 0, { map: PT.brick }))
    .mat('rockM', M(0xffffff, .95, 0, { map: PT.rock })).mat('tyreM', M(0xffffff, .85, 0, { map: PT.tyre })).mat('banner', M(0xffffff, .8, 0, { map: SG.banner })).mat('note', M(0xffffff, .7, 0, { map: SG.note }))
    .mat('hv', M(0xffffff, .6, 0, { map: SG.hv })).mat('fsign', M(0xffffff, .6, 0, { map: SG.fsign }))
    .mat('gravelpile', M(0xe0dbcf, 1, 0, { map: T.gravelS.clone() })).mat('tree', M(0x5a5640, 1)).mat('shrub', M(0x7a6852, 1)).mat('far', M(0x4a4a3c, 1))
    .mat('fence', M(0xffffff, .95, 0, { map: T.fence, bumpMap: T.fence, bumpScale: 1.5 })).mat('post', M(0xb9b6ae, .95))
    .mat('cond', M(0x5b6168, .45, .6)).mat('rust', M(0x4b3a31, .7, .35)).mat('brick', M(0x9a5a48, .95)).mat('yellow', M(0xf2c400, .6)).mat('ballW', M(0xeeeeee, .5)).mat('ballR', M(0xd5502a, .5)).mat('dark', M(0x30343a, .7, .2));
  I.mats.fence.userData.noShadow = true; I.mats.gravelpile.map.repeat.set(4, 4); I.mats.gravelpile.map.needsUpdate = true;

  const W = {}; // conductor centre-lines by circuit (kept for flow animation)
  const wire = (c, a, b, sag = .5, n = 12, r = .05) => { const pts = catenary(a, b, sag, n); (W[c] ||= []).push(pts); for (let i = 0; i < pts.length - 1; i++) I.span('m3', 'cond', pts[i], pts[i + 1], r, r); return pts; };
  const chain = (c, pts, sag = .4, r) => { for (let i = 0; i < pts.length - 1; i++) wire(c, pts[i], pts[i + 1], sag, 8, r); };
  const H = { blades: {}, breakers: {}, traps: [] };
  const mem = (a, b, t = .07, m = 'steel') => I.span('m3', m, a, b, t, t);
  const pad = (x, z, w = 1) => I.box('conc', x, 0, z, w, .3, w);

  // ---------- lattice ----------
  // square lattice section from y0 (width w0) to y1 (width w1); X bracing or zigzag
  function latSec(cx, cz, y0, y1, w0, w1, n, X = true, tl = .1, tb = .05, ry = 0, m = 'steel', mb = m) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const pt = (i, k) => { const t = i / n, w = (w0 + (w1 - w0) * t) / 2, sx = [-1, 1, 1, -1][k] * w, sz = [-1, -1, 1, 1][k] * w; return V(cx + sx * c + sz * s, y0 + (y1 - y0) * t, cz - sx * s + sz * c); };
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) {
      const a = pt(i, k), b = pt(i + 1, k), a2 = pt(i, (k + 1) % 4), b2 = pt(i + 1, (k + 1) % 4);
      mem(a, b, tl, m);
      if (i > 0) mem(a, a2, tb, mb);
      if (X || (i + k) % 2) mem(a, b2, tb, mb);
      if (X || (i + k) % 2 === 0) mem(a2, b, tb, mb);
    }
    for (let k = 0; k < 4; k++) mem(pt(n, k), pt(n, (k + 1) % 4), tb, mb);
  }
  // rectangular lattice beam from a to b (horizontal), width w (sideways) and depth d (vertical)
  function latBeam(a, b, w, d, n, t = .07, tb = .045, m = 'steel') {
    const dir = V().subVectors(b, a), side = V(-dir.z, 0, dir.x).normalize().multiplyScalar(w / 2), up = V(0, d / 2, 0);
    const C = (p, i, j) => V().copy(p).addScaledVector(side, i).addScaledVector(up, j);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let s = 0; s < n; s++) {
      const p0 = V().lerpVectors(a, b, s / n), p1 = V().lerpVectors(a, b, (s + 1) / n);
      corners.forEach(([i, j], k) => {
        const [i2, j2] = corners[(k + 1) % 4];
        mem(C(p0, i, j), C(p1, i, j), t, m);
        mem(C(p0, i, j), C(p0, i2, j2), tb, m);
        if ((s + k) % 2) mem(C(p0, i, j), C(p1, i2, j2), tb, m); else mem(C(p0, i2, j2), C(p1, i, j), tb, m);
      });
    }
    corners.forEach(([i, j], k) => { const [i2, j2] = corners[(k + 1) % 4]; mem(C(b, i, j), C(b, i2, j2), tb, m); });
  }
  // lightning spike: short lattice cone and a rod
  function spike(x, y, z, h = 6) { latSec(x, z, y, y + h * .55, .7, .16, 3, false, .05, .03); mem(V(x, y + h * .55, z), V(x, y + h, z), .045); }
  // gantry: two lattice columns and a lattice beam; axis 'x' means the beam runs east-west at z = c
  function gantry(axis, a0, a1, c, h, sp = 6, w = 1.1) {
    const P = t => axis === 'x' ? [t, c] : [c, t];
    for (const t of [a0, a1]) { const [x, z] = P(t); pad(x, z, 1.8); latSec(x, z, 0, h, w * 1.25, w * .75, Math.max(4, Math.round(h / 1.7)), false, .085, .045); if (sp) spike(x, h, z, sp); }
    const [x0, z0] = P(a0), [x1, z1] = P(a1);
    latBeam(V(x0, h - 1, z0), V(x1, h - 1, z1), 1.1, 1.3, Math.max(4, Math.round(Math.abs(a1 - a0) / 1.6)));
  }
  function mast(x, z, h = 30) { pad(x, z, 3); latSec(x, z, 0, h * .55, 2.6, 1.3, 9, false, .1, .05); latSec(x, z, h * .55, h * .85, 1.3, .4, 6, false, .07, .04); mem(V(x, h * .85, z), V(x, h, z), .05); }

  // insulator column (shed geometry) from a to b with shed radius r
  function insul(a, b, r, g = 'ins', m = 'ins', unit = 4) { // unit 4 (was 3.4): sheds a little further apart, pays for the photo details
    const L0 = a.distanceTo(b), n = Math.max(1, Math.round(L0 / (r * unit)));
    for (let i = 0; i < n; i++) I.span(g, m, V().lerpVectors(a, b, i / n), V().lerpVectors(a, b, (i + 1) / n), r, r);
  }
  // tension string from a clamp point, leaving toward `toward`; returns the line-side end
  function strain(p, toward, len, r = .14) { const e = V().subVectors(toward, p).normalize().multiplyScalar(len).add(p); insul(p, e, r, 'disc', 'glass', 4.3); return e; }
  // hanging (vertical) string: from p down by len
  function hang(p, len, r = .14) { const e = V(p.x, p.y - len, p.z); insul(p, e, r, 'disc', 'glass', 4.3); return e; }
  // V-string (your photos of the 400 kV gantries): two strings from the beam meet at the clamp that holds the down-lead
  function vstr(x, yb, z, drop, half = 1.7, r = .13) { const e = V(x, yb - drop, z); for (const sg of [-1, 1]) insul(V(x + sg * half, yb, z), e, r, 'disc', 'glass', 4.3); return e; }

  // ---------- switchgear ----------
  // support heights: 4 m at 400 kV (interconnections near the typical 8 m), 2.5–3 m below
  const HS = s => s >= 1 ? 4 : s >= .8 ? 3.3 : 2.2;
  function support(x, z, h, w = .5) { pad(x, z); I.box('steel2', x, .3, z, w, h - .3, w); I.box('steel2', x, h - .15, z, w * 1.8, .15, w * 1.8); }
  // live-tank breaker pole (Siemens 3AP2-type T head: two interrupters per pole at 420 kV)
  function cb(id, x, z, axis = 'z', s = 1) {
    const hs = HS(s), hc = 3.8 * s, y = hs + hc + .35 * s, half = 2.3 * s;
    support(x, z, hs); I.box('cab', x + (axis === 'z' ? .55 : 0), .3, z + (axis === 'z' ? 0 : .55), .7 * s + .2, 1.5 * s, .6 * s + .2);
    insul(V(x, hs, z), V(x, hs + hc, z), .34 * s);
    I.cyl('head', x, hs + hc, z, .42 * s, .7 * s);
    const a = axis === 'z' ? V(x, y, z - half) : V(x - half, y, z), b = axis === 'z' ? V(x, y, z + half) : V(x + half, y, z), mid = V(x, y, z);
    insul(mid, a, .3 * s); insul(mid, b, .3 * s);
    for (const e of [a, b]) I.span('cyl', 'head', V().lerpVectors(mid, e, .9), e, .33 * s, .33 * s);
    (H.breakers[id] ||= []).push({ x, z, y, axis, s });
    return [a, b];
  }
  function ct(x, z, s = 1) {
    const hs = HS(s), hc = 4 * s; support(x, z, hs);
    I.box('tank', x, hs, z, .9 * s, .6 * s, .9 * s);
    insul(V(x, hs + .6 * s, z), V(x, hs + .6 * s + hc, z), .36 * s);
    const yh = hs + .6 * s + hc; I.cyl('head', x, yh, z, .62 * s, .55 * s); I.free('hemi', 'head', V(x, yh + .55 * s, z), new THREE.Quaternion(), V(.62 * s, .4 * s, .62 * s));
    return V(x, yh + .4 * s, z);
  }
  function cvt(x, z, s = 1) {
    const hs = HS(s); support(x, z, hs); I.box('tank', x, hs, z, 1 * s, .8 * s, 1 * s);
    const y0 = hs + .8 * s, h = 4.4 * s;
    insul(V(x, y0, z), V(x, y0 + h / 2, z), .3 * s); I.cyl('head', x, y0 + h / 2 - .1, z, .24 * s, .2); insul(V(x, y0 + h / 2 + .1, z), V(x, y0 + h, z), .3 * s);
    I.cyl('head', x, y0 + h, z, .25 * s, .25 * s); return V(x, y0 + h + .25 * s, z);
  }
  function sa(x, z, s = 1) {
    const hs = HS(s); support(x, z, hs); I.box('cab', x + .35 * s, hs - .9 * s, z, .2, .3, .14);
    const h = 4.2 * s; insul(V(x, hs, z), V(x, hs + h, z), .26 * s);
    I.span('torus', 'head', V(x, hs + h - .5 * s, z), V(x, hs + h - .49 * s, z), .8 * s);
    return V(x, hs + h, z);
  }
  // centre-rotating double-break disconnector; the blade can turn 90° to open
  function ds(id, x, z, len, axis = 'z', s = 1, earth = true) {
    const hs = HS(s), hc = 3.6 * s, top = hs + hc + .25 * s;
    [-len / 2, 0, len / 2].forEach((o, k) => {
      const px = axis === 'z' ? x : x + o, pz = axis === 'z' ? z + o : z;
      support(px, pz, hs); insul(V(px, hs, pz), V(px, hs + hc, pz), .27 * s); I.cyl('head', px, hs + hc, pz, .2 * s, .25 * s);
      if (k === 0 && earth) { const ex = axis === 'z' ? px + .35 : px, ez = axis === 'z' ? pz : pz + .35; mem(V(ex, hs - .3, ez), V(ex, hs + 2.2 * s, ez + (axis === 'z' ? -1.8 * s : 0)), .05, 'head'); }
    });
    if (axis === 'z') I.box('cab', x + .6, .3, z, .5, 1.2, .45); else I.box('cab', x, .3, z + .6, .45, 1.2, .5);
    const a = axis === 'z' ? V(x, top, z - len / 2) : V(x - len / 2, top, z), b = axis === 'z' ? V(x, top, z + len / 2) : V(x + len / 2, top, z);
    const h = I.span('box', 'head', a, b, .14, .14);
    (H.blades[id] ||= []).push({ h, c: V(x, top, z), a: a.clone(), b: b.clone(), axis });
    return [a, b];
  }
  // pantograph: a scissor that reaches from its post up to the bus wire
  function panto(x, z, yTop, s = 1) {
    const hs = 3 * s, hc = 3.2 * s, y0 = hs + hc + .2;
    support(x, z, hs); insul(V(x, hs, z), V(x, hs + hc, z), .26 * s); I.cyl('head', x, hs + hc, z, .3 * s, .2);
    const mid = (y0 + yTop) / 2, w = .9 * s;
    for (const sg of [-1, 1]) { mem(V(x, y0, z), V(x + w * sg, mid, z), .05, 'head'); mem(V(x + w * sg, mid, z), V(x, yTop - .15, z), .05, 'head'); }
    I.span('box', 'head', V(x - .7, yTop - .15, z), V(x + .7, yTop - .15, z), .1, .1);
    return V(x, y0, z);
  }
  // 400 kV tension tower with the X waist and red-marked horns from the photos
  // lite: coarser lattice for the far towers added from the photos (they sit in the fog; keeps the triangle budget)
  function tower(x, z, h, arm, ry = 0, red = true, lite = false) {
    const c = Math.cos(ry), s = Math.sin(ry), R = (dx, dz) => V(x + dx * c + dz * s, 0, z - dx * s + dz * c);
    for (const [dx, dz] of [[-5, -5], [5, -5], [5, 5], [-5, 5]]) { const p = R(dx * 1.05, dz * 1.05); pad(p.x, p.z, 1.6); }
    latSec(x, z, 0, h * .52, 10, 2.6, lite ? 6 : 11, !lite, .14, .06, ry);
    latSec(x, z, h * .52, h * .74, 2.6, 5.5, 5, false, .12, .06, ry);
    const ya = h * .76, e0 = R(-arm - 1.5, 0), e1 = R(arm + 1.5, 0);
    latBeam(V(e0.x, ya, e0.z), V(e1.x, ya, e1.z), 2.2, 2.2, Math.round((2 * arm + 3) / (lite ? 3.5 : 2.2)), .1, .05);
    for (const sg of [-1, 1]) { const p = R(sg * arm * .45, 0); latSec(p.x, p.z, ya + 1.1, h, 1.8, .25, 4, false, .08, .045, ry, red ? 'red' : 'steel', 'steel'); }
    return { ph: [-1, 0, 1].map(k => { const p = R(k * arm, 0); return V(p.x, ya - 1.1, p.z); }), peaks: [-1, 1].map(k => { const p = R(k * arm * .45, 0); return V(p.x, h, p.z); }) };
  }
  // single-phase 400/330/35 kV autotransformer
  function at1(x, zc) {
    I.box('conc', x, 0, zc, 7.5, .35, 11.5);
    I.box('tank', x, .35, zc, 4.6, 4.2, 8.6); I.box('tank', x, 4.55, zc, 4.8, .22, 8.8);
    for (let k = -3; k <= 3; k++) for (const sg of [-1, 1]) I.box('tank', x + sg * 2.33, .35, zc + k * 1.2, .12, 4.2, .2);
    for (const zz of [zc - 2.2, zc + 2.2]) {
      for (let k = 0; k < 10; k++) I.box('rad', x + 3.25, .9, zz - 1.35 + k * .3, 1.4, 3.3, .05);
      I.box('rad', x + 2.7, 3.9, zz, .4, .25, 3.2); I.box('rad', x + 2.7, .9, zz, .4, .25, 3.2);
      for (const zf of [zz - .8, zz + .8]) I.cyl('dark', x + 3.25, .45, zf, .5, .3);
    }
    I.span('cyl', 'tank', V(x - 1.3, 6.5, zc - 3.1), V(x - 1.3, 6.5, zc + 3.1), .68);
    for (const zz of [zc - 2.4, zc + 2.4]) I.box('tank', x - 1.3, 4.77, zz, .22, 1.2, .22);
    I.box('cab', x - 2.9, .35, zc + 2, .6, 1.9, 1.1);
    const hvB = V(x + .5, 5.2, zc + 3.3), hvT = V(x + .5, 12.2, zc + 3.9);
    I.cyl('tank', x + .5, 4.6, zc + 3.3, .55, .7); insul(hvB, hvT, .44); I.span('torus', 'head', V().lerpVectors(hvB, hvT, .97), hvT, .75);
    const mvB = V(x + .5, 5.1, zc - 3.3), mvT = V(x + .5, 10.8, zc - 3.8);
    I.cyl('tank', x + .5, 4.6, zc - 3.3, .5, .6); insul(mvB, mvT, .38); I.span('torus', 'head', V().lerpVectors(mvB, mvT, .96), mvT, .62);
    for (const zz of [zc - 1.2, zc + .2]) insul(V(x - 1.6, 4.8, zz), V(x - 1.9, 6.6, zz), .18);
    return { hv: hvT, mv: mvT };
  }

  // ---------- ground, roads, fence ----------
  const F = L.fence;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), groundMaterial(T.ground));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const yard = new THREE.Mesh(new THREE.PlaneGeometry(F.x1 - F.x0, F.z1 - F.z0), new THREE.MeshStandardMaterial({ color: 0xffffff, map: T.gravel, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  yard.rotation.x = -Math.PI / 2; yard.position.set((F.x0 + F.x1) / 2, .03, (F.z0 + F.z1) / 2); yard.receiveShadow = true; scene.add(yard);
  // polygonOffset: roads and tracks always draw over the ground and yard, whatever the zoom. Overlapping layers need distinct
  // priorities (pr), not mm y-offsets: shoulders 2 < entry track 3 < yard roads 4 < road L458 5.
  // fields: texture by world position (24 m tiles), drawn over the ground like the yard
  const worldMappedFlat = map => worldMapped(new THREE.MeshStandardMaterial({ color: 0xffffff, map, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 1 / 24);
  const flat = (w, l, x, z, map, ry = 0, y = .06, pr = 2) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshStandardMaterial({ color: 0xffffff, map, roughness: .95, polygonOffset: true, polygonOffsetFactor: -pr, polygonOffsetUnits: -2 * pr })); m.rotation.set(-Math.PI / 2, 0, ry); m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; };
  T.road.repeat.set(1, 1600 / 15); flat(7.5, 1600, L.road.x, 0, T.road, L.road.rot, .05, 5);
  // gravel-and-dirt shoulders either side of the asphalt
  { const sh = T.gravel.clone(); sh.repeat.set(1.5, 900); sh.needsUpdate = true; for (const sg of [-1, 1]) flat(1.8, 1600, L.road.x + sg * 4.65, 0, sh, L.road.rot, .04).material.color.set(0xa39a88); }
  const trackT = T.gravel.clone(); trackT.repeat.set(8, 2); trackT.needsUpdate = true; flat(36, 7, -136, -48, trackT, 0, .045, 3);
  // yard roads of precast 2 m × 6 m plates; each road gets its own repeat so the plates keep their size
  for (const [x0, z0, x1, z1, w] of L.roads) { const len = Math.hypot(x1 - x0, z1 - z0), t = T.slab.clone(); t.repeat.set(w / 2, (len + w) / 6); t.needsUpdate = true; flat(w, len + w, (x0 + x1) / 2, (z0 + z1) / 2, t, Math.atan2(x1 - x0, z1 - z0), .07, 4); }
  {
    const run = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 3), r = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2;
      for (let i = 0; i < n; i++) { const t = (i + .5) / n; I.box('fence', x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, len / n - .12, F.h, .14, r); }
      for (let i = 0; i <= n; i++) { const t = i / n; I.box('post', x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, .26, F.h + .25, .26, r); }
    };
    run(F.x0, F.z0, F.x1, F.z0); run(F.x1, F.z0, F.x1, F.z1); run(F.x1, F.z1, F.site[1], F.z1); run(F.site[0], F.z1, F.x0, F.z1);
    run(F.x0, F.z1, F.x0, F.gate[1]); run(F.x0, F.gate[0], F.x0, F.z0);
    for (let k = 0; k < 2; k++) { const z0 = F.gate[k], z1 = (F.gate[0] + F.gate[1]) / 2; mem(V(F.x0, .2, z0), V(F.x0, .2, z1), .05, 'steel2'); mem(V(F.x0, 2.2, z0), V(F.x0, 2.2, z1), .05, 'steel2'); for (let i = 0; i <= 8; i++) { const z = z0 + (z1 - z0) * i / 8; mem(V(F.x0, .2, z), V(F.x0, 2.2, z), .025, 'steel2'); } }
    // small high-voltage warning triangles on the outside of the fence, about every 36 m (photos)
    for (let x = F.x0 + 18; x < F.x1; x += 36) { I.box('fsign', x, 1.4, F.z0 - .09, .35, .35, .01); if (x < F.site[0] - 1 || x > F.site[1] + 1) I.box('fsign', x, 1.4, F.z1 + .09, .35, .35, .01); }
    for (let z = F.z0 + 18; z < F.z1; z += 36) { I.box('fsign', F.x1 + .09, 1.4, z, .01, .35, .35); if (z < F.gate[0] - 1 || z > F.gate[1] + 1) I.box('fsign', F.x0 - .09, 1.4, z, .01, .35, .35); }
    comp('fence', { kind: 'fence', name: 'Perimeter fence' });
    pickBox('fence', F.x0 - 1, 0, F.z1 - 1, F.x1 + 1, 3, F.z1 + 1); pickBox('fence', F.x0 - 1, 0, F.z0 - 1, F.x0 + 1, 3, F.z1 + 1);
    pickBox('fence', F.x0 - 1, 0, F.z0 - 1, F.x1 + 1, 3, F.z0 + 1); pickBox('fence', F.x1 - 1, 0, F.z0 - 1, F.x1 + 1, 3, F.z1 + 1);
    label('fence', 'Gate', F.x0, 4, (F.gate[0] + F.gate[1]) / 2, 'minor');
  }
  // cable trenches and marshalling kiosks
  // cable trenches: precast channels with 0.5 m cover slabs (one mesh each so the slabs keep their size)
  for (const [[x0, z0], [x1, z1]] of L.trenches) {
    const len = Math.hypot(x1 - x0, z1 - z0) + .9, t = T.trench.clone(); t.repeat.set(1, len / .5); t.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.BoxGeometry(.9, .22, len).translate(0, .11, 0), new THREE.MeshStandardMaterial({ map: t, roughness: .95 }));
    m.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); if (z0 === z1) m.rotation.y = Math.PI / 2; m.receiveShadow = true; scene.add(m);
  }
  for (const id in L.kiosks) { const [x, z] = L.kiosks[id]; I.box('cab', x, .15, z, 1.1, 1.8, .55); I.box('conc', x, 0, z, 1.4, .15, .9); }
  comp('kiosk', { kind: 'kiosk', name: 'Bay marshalling kiosk' });
  for (const id in L.kiosks) { const [x, z] = L.kiosks[id]; pickBox('kiosk', x - .6, 0, z - .4, x + .6, 2, z + .4); }
  comp('trench', { kind: 'trench', name: 'Cable trench' });
  for (const [[x0, z0], [x1, z1]] of L.trenches) pickBox('trench', x0 - .5, 0, z0 - .5, x1 + .5, .3, z1 + .5);

  // ---------- line B: towers outside, 400 kV bay ----------
  const B = L.b400;
  const tB = tower(L.tB.x, L.tB.z, L.tB.h, L.tB.arm, 0);
  const tB2 = tower(90, 430, 36, 12, -.06);
  comp('towerB', { kind: 'tower400', name: 'Line B tension tower · to Vulcănești' });
  pickBox('towerB', 56, 0, 134, 88, 37, 146); label('towerB', 'Line B · 157 km from Vulcănești', 72, 38.5, L.tB.z);
  gantry('x', B.colX[0], B.colX[1], B.zG, 24, 7);
  comp('g400', { kind: 'gantry', name: '400 kV line gantry' }); pickBox('g400', 58, 0, 83, 86, 31, 85);
  gantry('x', B.colX[0], B.colX[1], B.zG2, 18, 6);
  comp('g400b', { kind: 'gantry', name: '400 kV transformer gantry' }); pickBox('g400b', 58, 0, 39, 86, 24, 41);
  comp('lt', { kind: 'linetrap', name: 'Line trap · line B, middle phase' });
  comp('cvt400', { kind: 'cvt', name: '400 kV voltage transformers' });
  comp('sa400', { kind: 'arrester', name: '400 kV surge arresters' });
  comp('ds400', { kind: 'disc', name: '400 kV line disconnector' });
  comp('ct400', { kind: 'ct', name: '400 kV current transformers · line B' });
  comp('cb400', { kind: 'cb', name: '400 kV circuit breaker · line B' });
  const g2s = [];
  B.ph.forEach((x, j) => {
    const clamp = V(x, 21.4, B.zG);
    const eL = strain(clamp, tB.ph[j], 4.2);
    const eT = strain(tB.ph[j], clamp, 4.2); strain(tB.ph[j], tB2.ph[j], 4.2);
    wire('lineB', eT, eL, 2.4, 24, .07);
    wire('lineBfar', tB.ph[j], tB2.ph[j], 9, 30, .07);
    const c1 = cvt(x, B.zCVT), s1 = sa(x, B.zSA);
    const [d0, d1] = ds('ds400', x, B.zDS, 7.4);
    const c2 = ct(x, B.zCT);
    const [k0, k1] = cb('cb400', x, B.zCB);
    let start = vstr(x, 22.35, B.zG, 2);
    if (j === 1) { // line trap hung from the gantry beam, in series with the down-lead
      const top = hang(V(x, 22, B.zLT), 1.6, .11), p = V(x, top.y - 2.6, B.zLT);
      I.cyl('dark', x, p.y, p.z, .82, 2.3); I.span('torus', 'head', V(x, p.y + 2.3, p.z), V(x, p.y + 2.31, p.z), .86); I.span('torus', 'head', V(x, p.y, p.z), V(x, p.y + .01, p.z), .86);
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; mem(V(x, p.y + 2.3, p.z), V(x + Math.cos(a) * .8, p.y + 2.3, p.z + Math.sin(a) * .8), .03, 'head'); }
      wire('bay400', start, V(x, p.y + 2.3, p.z), .2, 6); start = V(x, p.y, p.z); H.traps.push(V(x, p.y + 1.15, p.z));
      pickBox('lt', x - 1, p.y - .2, p.z - 1, x + 1, top.y + 1.8, p.z + 1);
    }
    chain('bay400', [start, c1, s1, d1, d0, c2, k1], .25);
    const g2 = vstr(x, 16.35, B.zG2, 1.8); g2s.push(g2);
    chain('bay400', [k0, g2], .2);
  });
  // shield wires with aviation marker balls (your photos), from tower peaks to gantry spikes
  const shield = (a, b, sag, balls) => { const pts = wire('shield', a, b, sag, 24, .035); if (balls) for (let i = 2; i < pts.length - 1; i += 4) I.free('sphLo', i % 8 === 2 ? 'ballR' : 'ballW', pts[i], new THREE.Quaternion(), V(.38, .38, .38)); };
  tB.peaks.forEach((p, k) => { shield(p, V(B.colX[k], 24 + 7, B.zG), 1.8, false); shield(p, tB2.peaks[k], 7, true); });
  // further towers of line B toward Vulcănești (appended after the first spans, so demo path indices stay the same)
  { let prev = tB2; for (const [x, z] of [[112, 720]]) { const t = tower(x, z, 36, 12, -.08, true, true); B.ph.forEach((_, j) => wire('lineBfar', prev.ph[j], t.ph[j], 9, 30, .07)); prev.peaks.forEach((p, k) => shield(p, t.peaks[k], 7, true)); prev = t; } }
  pickBox('cvt400', 64, 0, 74, 80, 9, 76); pickBox('sa400', 64, 0, 70, 80, 8, 72);
  pickBox('ds400', 64, 0, 60, 80, 8, 68); pickBox('ct400', 64, 0, 54, 80, 9, 56); pickBox('cb400', 64, 0, 44, 80, 8, 50);
  label('lt', 'Line trap', 72, 21, B.zLT); label('cb400', '400 kV breaker', 78, 9, B.zCB); label('ct400', 'Current transformers', 78, 9.5, B.zCT);
  label('ds400', 'Disconnector', 78, 8.5, B.zDS); label('cvt400', 'Voltage transformers', 78, 9, B.zCVT, 'minor'); label('sa400', 'Surge arresters', 66, 8.5, B.zSA, 'minor');

  // ---------- autotransformer bank ----------
  const K = L.bank;
  const units = K.xs.map(x => at1(x, K.zc));
  K.walls.forEach(x => { I.box('wall', x, 0, K.zc, .4, 9, 12); I.box('wall', x, 9, K.zc, .55, .15, 12.1); });
  comp('bank', { kind: 'at400', name: 'Autotransformer bank 400/330/35 kV' });
  comp('spare', { kind: 'at400', name: 'Spare autotransformer (4th unit)' });
  comp('walls', { kind: 'firewall', name: 'Firewalls' });
  pickBox('bank', 25, 0, 12, 70, 12.5, 24); pickBox('spare', 79, 0, 12, 89, 12.5, 24);
  K.walls.forEach(x => pickBox('walls', x - .4, 0, 12, x + .4, 9.2, 24));
  label('bank', 'Autotransformers 400/330 kV', 48, 14, K.zc); label('spare', 'Spare unit', 84, 13.5, K.zc); label('walls', 'Firewall', 57, 10, 24, 'minor');
  B.ph.forEach((x, j) => wire('at400', g2s[j], units[j].hv, 1.0, 16, .06));

  // ---------- 330 kV: autotransformer bay ----------
  const A3 = L.at330, BS = L.bus;
  gantry('x', 38, 58, A3.zG, 15, 5);
  comp('g330at', { kind: 'gantry', name: '330 kV gantry · autotransformer side' }); pickBox('g330at', 38, 0, 3, 58, 21, 5);
  const bayLow = (c, x, zFrom, zTo, y = 6.6) => { wire(c, V(x, y, zFrom), V(x, y, zTo), .12, 6, .06); };
  comp('cb330at', { kind: 'cb', name: '330 kV breaker · autotransformer bay' });
  comp('ct330at', { kind: 'ct', name: '330 kV current transformers · AT bay' });
  A3.ph.forEach((x, j) => {
    const g = V(x, 13.6, A3.zG); hang(V(x, 14.2, A3.zG), .6, .12);
    wire('at330', units[j].mv, g, .9, 14, .06);
    const c = ct(x, A3.zCT, .85); const [k0, k1] = cb('cb330at', x, A3.zCB, 'z', .85);
    chain('at330', [g, c, k1], .5);
    wire('at330', k0, V(x, 6.6, k0.z - 2), .1, 4); bayLow('at330', x, k0.z - 2, BS.z2[j]);
    panto(x, BS.z1[j], BS.h, .85); panto(x, BS.z2[j], BS.h, .85);
  });
  pickBox('cb330at', 41, 0, -12, 55, 7.5, -6); pickBox('ct330at', 41, 0, -4, 55, 8, -2);

  // ---------- 330 kV busbars: double portals carrying both buses ----------
  for (const gx of BS.gx) {
    for (const z of BS.cols) { pad(gx, z, 1.6); latSec(gx, z, 0, 13.5, 1.1, .7, 8, false, .08, .045); spike(gx, 13.5, z, 5); }
    for (let i = 0; i < 2; i++) latBeam(V(gx, 12.6, BS.cols[i]), V(gx, 12.6, BS.cols[i + 1]), .9, 1.1, 7);
    for (const z of [...BS.z1, ...BS.z2]) hang(V(gx, 12, z), .8, .12);
  }
  for (let i = 0; i < BS.gx.length - 1; i++) for (const z of [...BS.z1, ...BS.z2]) wire(BS.z1.includes(z) ? 'bus1' : 'bus2', V(BS.gx[i], BS.h, z), V(BS.gx[i + 1], BS.h, z), .6, 18, .06);
  comp('bus', { kind: 'bus', name: '330 kV busbars (bus 1 and bus 2)' });
  pickBox('bus', BS.x0, 9.5, -47, BS.x1, 12.5, -20); label('bus', '330 kV busbars', 16, 15.5, -33.5);
  comp('panto', { kind: 'panto', name: 'Pantograph disconnectors' });

  // ---------- 330 kV line bays to the north ----------
  const N = L.north;
  const shieldPeaks = [];
  for (const ln of L.lines330) {
    const xs = [ln.xc - 5, ln.xc, ln.xc + 5];
    gantry('x', ln.xc - 10, ln.xc + 10, N.zG, 17, 5);
    const tw = tower(ln.xc, N.zT, 30, 8, 0, false);
    const ry = Math.atan2(ln.far.x - ln.xc, ln.far.z - N.zT) + Math.PI;
    const tf = tower(ln.far.x, ln.far.z, 30, 8, ry, false);
    xs.forEach((x, j) => {
      panto(x, BS.z1[j], BS.h, .85); panto(x, BS.z2[j], BS.h, .85);
      const [k0, k1] = cb(ln.id, x, N.zCB, 'z', .85);
      bayLow(ln.id, x, BS.z1[j], k1.z + 2); wire(ln.id, V(x, 6.6, k1.z + 2), k1, .1, 4);
      const c = ct(x, N.zCT, .85); const [d0, d1] = ds('ds_' + ln.id, x, N.zDS, 6, 'z', .85); const v = cvt(x, N.zCVT, .85); const s = sa(x, N.zSA, .85);
      const clamp = V(x, 15.4, N.zG);
      chain(ln.id, [k0, c, d1, d0, v, s, V(x, clamp.y - .3, clamp.z + .6)], .5);
      const e = strain(clamp, tw.ph[j], 3.4, .12), et = strain(tw.ph[j], clamp, 3.4, .12);
      wire(ln.id, e, et, 1.6, 16, .06);
      // the far tower faces back toward the station, so its phase order is mirrored
      wire(ln.id + 'far', tw.ph[j], tf.ph[2 - j], 6, 26, .06);
    });
    tw.peaks.forEach((p, k) => shield(p, tf.peaks[1 - k], 6, false));
    { const d = V(ln.far.x - ln.xc, 0, ln.far.z - N.zT).normalize().multiplyScalar(290), t2 = tower(ln.far.x + d.x, ln.far.z + d.z, 30, 8, ry, false, true);
      xs.forEach((_, j) => wire(ln.id + 'far', tf.ph[j], t2.ph[j], 6, 26, .06)); tf.peaks.forEach((p, k) => shield(p, t2.peaks[k], 6, false)); }
    comp(ln.id, { kind: 'cb', name: ln.name });
    pickBox(ln.id, ln.xc - 8, 0, N.zG - 1, ln.xc + 8, 17, N.zCB + 3);
    comp(ln.id + 'T', { kind: 'tower330', name: '330 kV line tower' }); pickBox(ln.id + 'T', ln.xc - 10, 0, N.zT - 4, ln.xc + 10, 30, N.zT + 4);
    if (ln.id === 'lineC') label(ln.id, 'Line C bay · to MGRES', ln.xc, 19.5, N.zG);
  }

  // ---------- bus coupler: each pole sits between its two pantographs ----------
  L.coupler.ph.forEach((x, j) => {
    panto(x, BS.z1[j], BS.h, .85); panto(x, BS.z2[j], BS.h, .85);
    const zm = (BS.z1[j] + BS.z2[j]) / 2; const [k0, k1] = cb('coupler', x, zm, 'z', .85);
    bayLow('coupler', x, BS.z1[j], k1.z); bayLow('coupler', x, k0.z, BS.z2[j]);
  });
  comp('coupler', { kind: 'coupler', name: '330 kV bus coupler' });
  pickBox('coupler', -2, 0, -41, 12, 8, -26); label('coupler', 'Bus coupler', 5, 9, -33.5, 'minor');

  // ---------- 330/110 kV transformer and its 330 kV bay ----------
  const TR = L.tr;
  {
    I.box('conc', TR.xc, 0, TR.zc, 14.5, .35, 9);
    I.box('tank', TR.xc, .35, TR.zc, 11, 4.6, 5); I.box('tank', TR.xc, 4.95, TR.zc, 11.2, .2, 5.2);
    for (let k = 0; k < 16; k++) I.box('rad', TR.xc - 5 + k * .66, .8, TR.zc + 3.25, .05, 3.3, 1.4);
    I.span('cyl', 'tank', V(TR.xc - 4, 6.7, TR.zc + 1.2), V(TR.xc + 4, 6.7, TR.zc + 1.2), .6);
    [TR.xc - 5, TR.xc, TR.xc + 5].forEach((x, j) => {
      const bx = TR.xc + (j - 1) * 3.2, bot = V(bx, 5.15, TR.zc - 1.9), top = V(bx, 10.6, TR.zc - 2.6);
      insul(bot, top, .3); I.span('torus', 'head', V().lerpVectors(bot, top, .96), top, .5);
      const c = ct(x, TR.zCT, .85); const [k0, k1] = cb('tr', x, TR.zCB, 'z', .85);
      chain('tr330', [top, c, k1], .4);
      wire('tr330', k0, V(x, 6.6, k0.z - 2), .1, 4); bayLow('tr330', x, k0.z - 2, BS.z2[j]);
      panto(x, BS.z1[j], BS.h, .85); panto(x, BS.z2[j], BS.h, .85);
    });
    comp('tr', { kind: 'tr330', name: 'Autotransformer 330/110 kV (existing)' });
    pickBox('tr', TR.xc - 6, 0, TR.zc - 3, TR.xc + 6, 11, TR.zc + 4); label('tr', '330/110 kV transformer', TR.xc, 12.5, TR.zc);
  }

  // ---------- 110 kV yard ----------
  const E = L.b110;
  for (const z of E.portals) { for (const x of [-76.5, -89.5]) { pad(x, z, 1.2); latSec(x, z, 0, 9.5, .8, .55, 6, false, .06, .035); } latBeam(V(-76.5, 9, z), V(-89.5, 9, z), .7, .8, 8, .05, .035); E.busX.forEach(x => hang(V(x, 8.6, z), .6, .09)); }
  for (let i = 0; i < E.portals.length - 1; i++) E.busX.forEach(x => wire('bus110', V(x, E.h, E.portals[i]), V(x, E.h, E.portals[i + 1]), .4, 12, .05));
  comp('bus110', { kind: 'bus110', name: '110 kV busbar' }); pickBox('bus110', -90, 6, 2, -75, 10, 70); label('bus110', '110 kV yard', -83, 11.5, 36);
  E.inc.forEach((z, j) => {
    const top = V(-51.6, 7.8, z); insul(V(-50.9, 5.15, z), top, .2);
    const [k0, k1] = cb('inc110', -62, z, 'x', .6); const c = ct(-68, z, .6); const p = panto(E.busX[j], z, E.h, .6);
    chain('inc110', [top, k1], .3); wire('inc110', k0, c, .2, 6); wire('inc110', c, p, .2, 6);
  });
  E.feeders.forEach((zc, f) => {
    const zs = [zc - 2.2, zc, zc + 2.2], dz = (zc - 42) * .15;
    for (const z of [zc - 4.5, zc + 4.5]) { pad(E.xG, z, 1.2); latSec(E.xG, z, 0, 11, .8, .55, 7, false, .06, .035); }
    latBeam(V(E.xG, 10.4, zc - 4.5), V(E.xG, 10.4, zc + 4.5), .7, .8, 6, .05, .035);
    const tx = -176, tz = zc + dz;
    latSec(tx, tz, 0, 18, 3.2, 1, 7, false, .08, .045); latBeam(V(tx, 16.5, tz - 4.5), V(tx, 16.5, tz + 4.5), .8, .9, 6, .05, .035);
    zs.forEach((z, j) => {
      const p = panto(E.busX[j], z, E.h, .6);
      const [k0, k1] = cb('feed' + f, E.xCB, z, 'x', .6); const c = ct(E.xCT, z, .6); const [d0, d1] = ds('ds110_' + f, E.xDS, z, 4, 'x', .6, false);
      wire('feed' + f, p, k1, .2, 8); chain('feed' + f, [k0, c, d1, d0, V(E.xG, 9.3, z)], .3);
      const e = strain(V(E.xG, 9.8, z), V(tx, 15.5, z + dz), 1.6, .1);
      wire('feed' + f, e, V(tx, 15.4, z + dz), 1.6, 16, .05);
    });
    // the physical link to the (mock) city: one more tower, then a 110/10 kV city substation at the edge of the districts.
    // Appended after the bay wires, so the flow streaks carry on into the city.
    const t2 = -245, gx = -300, xT = -310;
    latSec(t2, tz, 0, 18, 3.2, 1, 7, false, .08, .045); latBeam(V(t2, 16.5, tz - 4.5), V(t2, 16.5, tz + 4.5), .8, .9, 6, .05, .035);
    for (const zz of [tz - 4.5, tz + 4.5]) { pad(gx, zz, 1.2); latSec(gx, zz, 0, 11, .8, .55, 7, false, .06, .035); } latBeam(V(gx, 10.4, tz - 4.5), V(gx, 10.4, tz + 4.5), .7, .8, 6, .05, .035);
    I.box('conc', xT, 0, tz, 6, .3, 8); I.box('tank', xT, .3, tz, 3.4, 3.2, 5); I.box('tank', xT, 3.5, tz, 3.6, .15, 5.2);
    for (let k = 0; k < 8; k++) I.box('rad', xT - 1.4 + k * .4, .6, tz + 2.7, .05, 2.4, .8);
    I.span('cyl', 'tank', V(xT + 1, 4.3, tz - 2), V(xT + 1, 4.3, tz + 2), .35);
    zs.forEach((z, j) => {
      const zp = z + dz, mid = V(t2, 15.4, zp), bush = V(xT - .8, 5.6, tz + (j - 1) * 1.2);
      hang(V(t2, 16.4, zp), 1, .1);
      wire('feed' + f, V(tx, 15.4, zp), mid, 2.2, 20, .05);
      const e = strain(V(gx, 9.8, zp), mid, 1.6, .1); wire('feed' + f, mid, e, 1.8, 20, .05);
      insul(V(xT - .8, 3.65, bush.z), bush, .15); wire('feed' + f, V(gx, 9.3, zp), bush, .3, 8, .05);
    });
  });
  { I.box('bld', -296, 0, 84, 8, 3.6, 12); I.box('roof', -296, 3.6, 84, 8.3, .2, 12.3);
    comp('citysub', { kind: 'citysub', name: 'City substation 110/10 kV (schematic)' }); pickBox('citysub', -316, 0, 14, -290, 12, 92); label('citysub', 'City substation 110/10 kV', -304, 14, 44, 'minor'); }
  comp('feeders', { kind: 'feeder', name: '110 kV feeders to the city' }); pickBox('feeders', -114, 0, 20, -90, 11, 64); label('feeders', 'Feeders to Chișinău', -112, 13, 44, 'minor');

  // ---------- control building ----------
  const Bd = L.building, bx = (Bd.x0 + Bd.x1) / 2, bz = (Bd.z0 + Bd.z1) / 2, bw = Bd.x1 - Bd.x0, bd = Bd.z1 - Bd.z0;
  for (const [x, z, w, d] of [[bx, Bd.z0 + .15, bw, .3], [bx, Bd.z1 - .15, bw, .3], [Bd.x0 + .15, bz, .3, bd], [Bd.x1 - .15, bz, .3, bd]]) I.box('bld', x, 0, z, w, Bd.h, d);
  I.box('roof', bx, Bd.h, bz, bw + .3, .25, bd + .3);
  // parapet all round, with a metal coping
  for (const [x, z, w, d] of [[bx, Bd.z0, bw + .3, .25], [bx, Bd.z1, bw + .3, .25], [Bd.x0, bz, .25, bd + .3], [Bd.x1, bz, .25, bd + .3]]) { I.box('bld', x, Bd.h + .25, z, w, .5, d); I.box('steel2', x, Bd.h + .75, z, w + .04, .05, d + .04); }
  // facades drawn to size: windows and the door are in the texture (left edge = as seen from outside)
  { const wins = [...Array(7)].map((_, k) => 3 + k * 4.3), mob = !!opts.mobile;
    const fac = (tex, w, x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, Bd.h).translate(0, Bd.h / 2, 0), new THREE.MeshStandardMaterial({ map: tex, roughness: .9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); m.position.set(x, 0, z); m.rotation.y = ry; m.receiveShadow = true; scene.add(m); };
    fac(facade(bw, Bd.h, wins, bw - 6, mob), bw, bx, Bd.z1 + .01, 0);
    fac(facade(bw, Bd.h, wins.map(x => bw - x), null, mob), bw, bx, Bd.z0 - .01, Math.PI);
    fac(facade(bd, Bd.h, [4, 10], null, mob), bd, Bd.x0 - .01, bz, -Math.PI / 2);
    fac(facade(bd, Bd.h, [], null, mob), bd, Bd.x1 + .01, bz, Math.PI / 2);
    I.mats.roof.map = T.roof; T.roof.repeat.set(bw / 2, bd / 2); }
  I.box('conc', Bd.x1 - 6, 0, Bd.z1 + 1, 3, .2, 2);
  for (const x of [Bd.x0 + 5, Bd.x0 + 14]) I.box('white', x, 1.9, Bd.z1 + .4, 1, .7, .55);
  // roof equipment: access hatch, two AC condensers, vent pipes, drain outlets
  { const y = Bd.h + .25;
    I.box('cab', Bd.x0 + 9, y, bz + 2, 1.1, .35, 1.1); I.box('steel2', Bd.x0 + 9, y + .35, bz + 2, 1.2, .06, 1.2);
    for (const x of [Bd.x0 + 15, Bd.x0 + 17.5]) { I.box('white', x, y, Bd.z1 - 2.2, 1.6, .9, .7); I.cyl('dark', x, y + .2, Bd.z1 - 2.58, .3, .02); }
    for (const x of [Bd.x0 + 21, Bd.x0 + 25]) { I.cyl('steel2', x, y, bz - 2, .07, .7); I.cyl('steel2', x, y + .7, bz - 2, .11, .06); }
    for (const x of [Bd.x0 + 6, Bd.x1 - 6]) I.box('steel2', x, Bd.h + .3, Bd.z1 + .2, .18, .1, .45); }
  // telecom: a 12 m triangular lattice mast at the north-east corner carrying the microwave link dish to dispatch,
  // two sector panels and a whip, plus a GPS/satellite dish on a short stand (time sync and backup link). Assumed.
  { const mx = Bd.x1 - 3, mz = Bd.z0 + 2.5, y0 = Bd.h + .25, H = 12, r = .42;
    const leg = k => [Math.cos(k * 2.094 + .5) * r, Math.sin(k * 2.094 + .5) * r];
    I.box('conc', mx, y0, mz, 1.4, .25, 1.4);
    for (let k = 0; k < 3; k++) { const [a, b] = leg(k); mem(V(mx + a, y0 + .25, mz + b), V(mx + a, y0 + H, mz + b), .045, 'steel2'); }
    for (let y = y0 + .25, j = 0; y < y0 + H - .1; y += 1, j++) for (let k = 0; k < 3; k++) {
      const [a, b] = leg(k), [c, d] = leg((k + 1) % 3), yt = Math.min(y + 1, y0 + H);
      mem(V(mx + a, y, mz + b), V(mx + c, y, mz + d), .02, 'steel2'); mem(V(mx + (j % 2 ? a : c), y, mz + (j % 2 ? b : d)), V(mx + (j % 2 ? c : a), yt, mz + (j % 2 ? d : b)), .018, 'steel2'); }
    mem(V(mx, y0 + H, mz), V(mx, y0 + H + 2.2, mz), .025, 'steel2');                          // lightning rod
    for (let k = 0; k < 2; k++) { const [a, b] = leg(k); I.box('white', mx + a * 1.6, y0 + H - 2.4, mz + b * 1.6, .3, 1.4, .1, -(k * 2.094 + .5)); }  // sector panels
    // microwave dish: drum with a radome face, on a short arm, aimed north-east
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)).premultiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -Math.PI * .75));
    const dp = V(mx + .7, y0 + H - 4.2, mz - .7); mem(V(mx, y0 + H - 4.2, mz), dp, .03, 'steel2');
    I.free('cyl', 'white', dp, q, V(.6, .35, .6)); I.free('cyl', 'steel2', dp.clone().add(V(-.06, 0, .06)), q, V(.62, .04, .62));
    comp('telecom', { kind: 'telecom', name: 'Telecom mast' }); pickBox('telecom', mx - 1, y0, mz - 1.2, mx + 1.2, y0 + H + 2.2, mz + 1);
    // GPS / satellite dish on a stand, tilted up towards the southern sky
    const sx = Bd.x0 + 4, sz = Bd.z0 + 3; I.box('conc', sx, y0, sz, 1, .15, 1); mem(V(sx, y0 + .15, sz), V(sx, y0 + 1.3, sz), .05, 'steel2');
    I.free('dish', 'dishW', V(sx, y0 + 1.4, sz + .1), new THREE.Quaternion().setFromEuler(new THREE.Euler(-.75, 0, 0)), V(.55, .55, .55));
    mem(V(sx, y0 + 1.4, sz + .1), V(sx, y0 + 1.75, sz + .55), .015, 'steel2'); I.cyl('dark', sx, y0 + 1.72, sz + .55, .05, .1); }
  comp('building', { kind: 'building', name: 'Control building' }); pickBox('building', Bd.x0, 0, Bd.z0, Bd.x1, 5.5, Bd.z1);
  label('building', 'Control building', bx, 8, bz);

  // ---------- details from the reference photos and videos (30 Nov 2026) ----------
  // chain-link construction gate in the south fence, with the site banner and signs (video IMG_1460)
  {
    const [g0, g1] = F.site, z = F.z1, gm = (g0 + g1) / 2, top = 2.4;
    for (const x of [g0, g1]) { pad(x, z, .6); I.cyl('rust', x, 0, z, .09, top + .3, 'cyl6'); }
    for (const [a, b] of [[g0, gm - .05], [gm + .05, g1]]) {
      for (const y of [.15, top]) mem(V(a, y, z), V(b, y, z), .04, 'rust');
      mem(V(a, .15, z), V(a, top, z), .04, 'rust'); mem(V(b, .15, z), V(b, top, z), .04, 'rust');
      for (let k = 1; k < 13; k++) { const x = a + (b - a) * k / 13; mem(V(x, .15, z), V(x, top, z), .008, 'steel2'); }
      for (let k = 1; k < 7; k++) { const y = .15 + (top - .15) * k / 7; mem(V(a, y, z), V(b, y, z), .008, 'steel2'); }
    }
    // signs with the wording from the video: contractor banner, "close the gate" note (RO/EN/RU), high-voltage plate
    I.box('banner', g0 + 1.9, .5, z + .06, 2.3, 1.85, .02);
    I.box('note', gm + 1.3, 1.45, z + .06, .9, .55, .02);
    I.box('hv', gm + 2.6, 1.2, z + .06, .45, .75, .02);
    // rubble mound with real-size bricks, concrete chunks outside the fence (same video)
    let sd = 41; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const px = g0 - 8, pz = z + 6, R = 3.1, H = 1.15, hAt = d => H * Math.sqrt(Math.max(0, 1 - (d / R) ** 2));
    I.free('mound', 'rubble', V(px, -.05, pz), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), .7), V(R, H, R * .85));
    for (let i = 0; i < 90; i++) {
      const a = r() * 6.3, d = r() < .75 ? r() * R : R + r() * 2.2, half = r() < .3, q = new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - .5) * 1.2, r() * 6.3, (r() - .5) * 1.2));
      I.free('box', 'brickT', V(px + Math.cos(a) * d, hAt(d) * .92, pz + Math.sin(a) * d * .85), q, V(half ? .12 : .25, .065, .12));
    }
    for (let i = 0; i < 22; i++) { const a = r() * 6.3, d = r() * (R + 1.5), s2 = .12 + r() * .35; I.free('rock', 'conc', V(px + Math.cos(a) * d, hAt(d) * .85 - s2 * .2, pz + Math.sin(a) * d * .85), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3)), V(s2 * (1 + r()), s2 * .6, s2)); }
    // stack of three slabs with two tyres lying on top and one leaning against it
    for (let k = 0; k < 3; k++) I.box('conc', g1 + 7, k * .26, z + 4, 2.4, .25, 1.2, (k - 1) * .03);
    I.free('tyre', 'tyreM', V(g1 + 6.5, .78, z + 4), new THREE.Quaternion(), V(1, 1, 1)); I.free('tyre', 'tyreM', V(g1 + 7.55, .78, z + 3.95), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), .4), V(1, 1, 1));
    I.free('tyre', 'tyreM', V(g1 + 8.6, .02, z + 4.6), new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 1.25), V(1, 1, 1));
    comp('sitegate', { kind: 'sitegate', name: 'Construction gate (south fence)' }); pickBox('sitegate', g0 - 12, 0, z - 1, g1 + 9, 3, z + 10);
    label('sitegate', 'Construction gate', gm, 4.2, z, 'minor');
  }
  // floodlight mast with a lamp platform beside the transformers (IMG_1459, IMG_1466)
  {
    const [x, z] = L.flood, h = 22; pad(x, z, 2);
    latSec(x, z, 0, h, 1.5, .6, 9, false, .07, .04);
    I.box('steel2', x, h, z, 2.2, .12, 2.2);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) mem(V(x + a * 1.1, h, z + b * 1.1), V(x + a * 1.1, h + 1, z + b * 1.1), .025, 'steel2');
    for (let k = 0; k < 4; k++) I.box('head', x - .75 + k * .5, h + .15, z + .9, .4, .55, .22, .3);
    comp('flood', { kind: 'flood', name: 'Floodlight mast' }); pickBox('flood', x - 1.2, 0, z - 1.2, x + 1.2, h + 1.2, z + 1.2);
    label('flood', 'Floodlight mast', x, h + 3, z, 'minor');
  }
  // tall plain concrete column between two lattice columns, at the east end (IMG_1463, IMG_1466)
  {
    const { x, z } = L.cportal, h = 20;
    for (const zz of [z[0], z[2]]) { pad(x, zz, 1.6); latSec(x, zz, 0, h, 1.2, .75, 9, false, .085, .045); spike(x, h, zz, 6); }
    pad(x, z[1], 1.4); I.cyl('conc', x, 0, z[1], .42, 25.5); I.cyl('conc', x, 25.5, z[1], .3, .3);
    latBeam(V(x, h - 1, z[0]), V(x, h - 1, z[2]), 1, 1.2, 14);
    for (const zz of [z[0] + 6, z[1] + 6, z[2] - 3]) hang(V(x, h - 1.6, zz), 2, .12);
    comp('cportal', { kind: 'cportal', name: 'Portal with a concrete column (east end)' }); pickBox('cportal', x - 1.5, 0, z[0] - 1, x + 1.5, 26, z[2] + 1);
  }
  // older dark steel portal with suspension strings, in the existing part of the yard (IMG_1457)
  {
    const { x, z } = L.oldPortal, h = 10;
    for (const zz of z) { pad(x, zz, 1); I.cyl('rust', x, 0, zz, .22, h); }
    I.span('cyl', 'rust', V(x, h - .2, z[0] - .4), V(x, h - .2, z[1] + .4), .2);
    for (const zz of L.b110.inc) hang(V(x, h - .4, zz), 1.3, .11);
    comp('oldportal', { kind: 'oldportal', name: 'Older steel portal (existing yard)' }); pickBox('oldportal', x - 1, 0, z[0] - 1, x + 1, h + .5, z[1] + 1);
  }

  // ---------- masts, station service, props ----------
  L.masts.forEach(([x, z]) => { mast(x, z); pickBox('mast', x - 1.5, 0, z - 1.5, x + 1.5, 30, z + 1.5); });
  comp('mast', { kind: 'mast', name: 'Lightning mast' }); label('mast', 'Lightning mast', 10, 31, 30, 'minor');
  I.box('conc', 110, 0, 10, 4.5, .3, 4.5); I.box('tank', 110, .3, 10, 2.4, 2.4, 2); for (let k = 0; k < 5; k++) I.box('rad', 108.3 + k * .85, .5, 11.3, .05, 1.8, .7);
  for (let k = 0; k < 3; k++) insul(V(109.3 + k * .7, 2.7, 9.6), V(109.3 + k * .7, 3.6, 9.6), .1);
  comp('ss', { kind: 'ss', name: 'Station service transformer' }); pickBox('ss', 108, 0, 8, 112, 3.7, 12.5);
  for (const [x, z, r] of [[100, 36, 6], [-5, 42, 7], [32, 54, 5], [104, -6, 5], [4, -102, 5], [-40, 50, 4]]) I.free('mound', 'dirt', V(x, -.25, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), x * .37), V(r, r * .42, r * .75));
  // a joke tag on the biggest pile
  comp('dirtpile', { kind: 'dirtpile', name: 'Pile of dirt' }); pickBox('dirtpile', -12, 0, 36, 2, 3.2, 48); label('dirtpile', 'Pile of dirt', -5, 5, 42, 'minor');
  for (const [x, z, r] of [[-128, 2, 4], [-131, 16, 3.5], [-126, -14, 3]]) I.free('mound', 'gravelpile', V(x, -.05, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), z), V(r, r * .6, r));
  // two parked semi-trailers without their tractors (white box vans, as in the photos; details are typical, not seen)
  { const wg = new THREE.CylinderGeometry(1, 1, 1, 18); wg.rotateZ(Math.PI / 2); I.geo('wheel', wg); }
  for (const [x, z, r] of [[-134, 30, .08], [-136, 46, -.05]]) {
    const q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), r), o = V(x, 0, z);
    // local frame: +z towards the front (kingpin end), +x to the side; boxes are base-anchored
    const P = (lx, ly, lz) => V(lx, ly, lz).applyQuaternion(q).add(o), bx = (m, lx, ly, lz, sx, sy, sz) => I.free('box', m, P(lx, ly, lz), q, V(sx, sy, sz));
    bx('white', 0, 1.25, 0, 2.55, 2.75, 13.4);                                                    // box body, roof at 4 m
    for (let k = -6; k <= 6; k++) for (const s of [-1, 1]) bx('white', s * 1.29, 1.27, k * 1.05, .04, 2.71, .09);   // side ribs
    for (const s of [-1, 1]) bx('red', s * 1.3, 1.3, 0, .02, .07, 13);                            // reflective strip
    bx('dark', 0, 1.27, -6.71, .05, 2.7, .03);                                                    // rear door seam
    for (const lx of [-.95, -.35, .35, .95]) bx('steel2', lx, 1.35, -6.73, .05, 2.5, .05);        // door lock bars
    for (const s of [-1, 1]) bx('red', s * 1.05, .95, -6.72, .3, .14, .05);                       // tail lights
    bx('red', 0, .55, -6.45, 2.35, .14, .14); for (const s of [-1, 1]) bx('dark', s * .8, .69, -6.45, .1, .56, .1);  // underride bar
    for (const s of [-1, 1]) bx('dark', s * .5, .92, 0, .14, .33, 13);                            // frame beams
    for (const lz of [-5.3, -4, -2.7]) {                                                          // three axles, wide single tyres
      bx('dark', 0, .5, lz, 2.1, .08, .12);
      for (const s of [-1, 1]) { I.free('wheel', 'tyreM', P(s * 1.06, .53, lz), q, V(.38, .53, .53)); I.free('wheel', 'steel2', P(s * 1.08, .53, lz), q, V(.4, .28, .28)); }
    }
    for (const s of [-1, 1]) { bx('dark', s * 1.06, .25, -6.15, .45, .6, .02); bx('dark', s * 1.15, 1.08, -4, .4, .1, 3.3); }  // mud flaps, mudguard ledge
    for (const s of [-1, 1]) for (const y of [.55, .85]) bx('steel2', s * 1.22, y, 1.1, .04, .08, 4.6);  // side underrun rails
    for (const s of [-1, 1]) { bx('steel2', s * .95, .12, 4.1, .14, 1.13, .14); bx('steel2', s * .95, 0, 4.1, .32, .12, .32); }  // landing legs and feet
    bx('steel2', 0, .62, 4.1, 2.0, .08, .08);                                                    // leg cross brace
    bx('dark', 0, 1.15, 5.6, 1.4, .1, 1.4);                                                      // kingpin plate
    bx('steel2', 0, 1.9, 6.72, 1.9, 1.7, .6);                                                    // refrigeration unit on the front wall
  }
  // late-autumn surroundings, laid out after the satellite view: farm fields, an orchard to the east, tree lines along
  // field edges and the road, a clump of trees by the old buildings, and bushes along the margins. Positions are assumed.
  let greenTris = 0;
  {
    let sd = 4242; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const FT = fieldTextures(), fm = {};
    for (const [x0, z0, x1, z1, t] of L.fields.concat([[...L.orchard, 'orchard']])) {
      fm[t] ||= worldMappedFlat(FT[t]);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), fm[t]); m.position.set((x0 + x1) / 2, .02, (z0 + z1) / 2); m.receiveShadow = true; scene.add(m);
    }
    // orchard: rows every 4 m along z, a small bare tree every 3 m
    { const P = [], [ox0, oz0, ox1, oz1] = L.orchard; for (let x = ox0 + 2; x < ox1; x += 4) for (let z = oz0 + 2; z < oz1; z += 3) if (r() > .04) P.push([x + (r() - .5) * .3, z + (r() - .5) * .4, 2.6 + r() * 1.2]);
      const o = orchardTrees(P); scene.add(o); greenTris += o.userData.tris; }
    const rx = z => L.road.x + .1 * z, F = L.fence, T = [];
    // the poplar from the photos, by the road
    T.push([-170, -30, 17, 'poplar']);
    // sparse trees along the road
    for (let z = -400; z <= 400; z += 22 + r() * 16) for (const side of [-1, 1]) {
      if ((z > 0 && z < 85) || Math.abs(z + 30) < 10 || r() < .45) continue;
      if (side > 0 && z > -60 && z < 65) continue;
      const pop = r() < .35; T.push([rx(z) + side * (side > 0 ? 11 + r() * 3 : 15 + r() * 4), z, pop ? 15 + r() * 5 : 8 + r() * 5, pop ? 'poplar' : 'round']);
    }
    // windbreaks along some field edges (walnut/acacia-like rows), with gaps
    const row = (x0, z0, x1, z1, step) => { const n = Math.hypot(x1 - x0, z1 - z0) / step; for (let i = 0; i <= n; i++) if (r() > .25) { const t = i / n; T.push([x0 + (x1 - x0) * t + (r() - .5) * 2, z0 + (z1 - z0) * t + (r() - .5) * 2, 7 + r() * 6, r() < .2 ? 'poplar' : 'round']); } };
    row(-140, -428, 250, -428, 9); row(430, -110, 430, 410, 10); row(-300, -428, -210, -428, 9); row(-140, 425, 60, 425, 9);
    // a clump of older trees by the old part of the station (north-west corner, as on the satellite)
    for (let i = 0; i < 9; i++) T.push([-128 - r() * 10, -100 + r() * 40, 9 + r() * 6, 'round']);
    // bushes along field margins and the fence
    for (let i = 0; i < 70; i++) { const f = L.fields[(r() * L.fields.length) | 0], side = (r() * 4) | 0, t = r(), x = side < 2 ? f[0] + (f[2] - f[0]) * t : side === 2 ? f[0] - 3 : f[2] + 3, z = side >= 2 ? f[1] + (f[3] - f[1]) * t : side === 0 ? f[1] - 3 : f[3] + 3;
      if (Math.abs(x - rx(z)) > 10) T.push([x, z, 1.4 + r() * 1.4, 'bush']); }
    for (let i = 0; i < 16; i++) { const t = r(), side = r() < .5; T.push(side ? [F.x0 + (F.x1 - F.x0) * t, F.z0 - 5 - r() * 4, 1.3 + r(), 'bush'] : [F.x1 + 5 + r() * 4, F.z0 + (F.z1 - F.z0) * t, 1.3 + r(), 'bush']); }
    const g = buildTrees(T, 7); scene.add(g); greenTris += g.userData.tris;
  }
  // roadside 10 kV distribution line: concrete poles, a crossarm with two pin insulators and one on the pole top, three sagging wires
  { let prev = null;
    for (let z = -300; z <= 300; z += 45) {
      const x = -159 + z * .1; I.cyl('post', x, 0, z, .16, 10, 'cyl6'); I.box('post', x, 9, z, 2.2, .15, .15);
      const pins = [V(x - .95, 9.15, z), V(x, 10, z), V(x + .95, 9.15, z)]; pins.forEach(p => I.cyl('white', p.x, p.y, p.z, .06, .2));
      const tops = pins.map(p => V(p.x, p.y + .2, p.z)); if (prev) tops.forEach((t, k) => wire('dist', prev[k], t, .45, 12, .018)); prev = tops;
    }
    comp('dist', { kind: 'dist', name: 'Roadside 10 kV distribution line' }); pickBox('dist', -195, 0, -300, -120, 10.5, 300); }
  // dry weeds: thousands of crossed-quad tufts outside the fence, dense near it and thinner further out (photos and videos)
  {
    const q = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), parts = [0, 1, 2].map(k => q.clone().rotateY(k * Math.PI / 3));
    const pos = [], uv = [], idx = []; parts.forEach((p, k) => { pos.push(...p.attributes.position.array); uv.push(...p.attributes.uv.array); idx.push(...[...p.index.array].map(i => i + k * 4)); });
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    tg.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); tg.setIndex(idx); // normals up: lit like the ground
    I.geo('tuft', tg).mat('weed', M(0xffffff, 1, 0, { map: T.weed, alphaTest: .45, side: THREE.DoubleSide })); I.mats.weed.userData.noShadow = true;
    I.mats.weed.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb /= max( sampledDiffuseColor.a, .05 );').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize( vNormal );'); };
    // mipmaps blend in the black of transparent texels (undone above); double-sided faces seen from behind flip the normal down and go black, so keep it up
    let sd = 23; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const N = opts.mobile ? 1600 : 3500; let n = 0, guard = 0; // was 9000: Mihai found the field too busy
    while (n < N && guard++ < N * 20) {
      const x = -320 + r() * 740, z = -380 + r() * 800;
      const dx = Math.max(F.x0 - x, x - F.x1, 0), dz = Math.max(F.z0 - z, z - F.z1, 0), d = Math.hypot(dx, dz);
      if (d < 1.5) continue;
      if (r() > (d < 40 ? .8 : d < 150 ? .3 : .1)) continue;
      if (Math.abs(x - (L.road.x + .1 * z)) < 6.5) continue;                       // road + shoulders
      if (L.fields.concat([L.orchard]).some(f => x > f[0] - 1 && x < f[2] + 1 && z > f[1] - 1 && z < f[3] + 1)) continue; // ploughed fields and orchard
      if (x > -142 && x < -122 && z > -20 && z < 60) continue;                     // gravel lot and trailers
      if (Math.abs(z + 48) < 5 && x < F.x0 && x > -156) continue;                   // gate track
      if (x > F.site[0] - 14 && x < F.site[1] + 12 && z > F.z1 && z < F.z1 + 12) continue; // site gate rubble
      const h = .5 + r() * 1.1, w = .7 + r() * .8, tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - .5) * .25, r() * 6.3, (r() - .5) * .25));
      I.free('tuft', 'weed', V(x, 0, z), tilt, V(w, h, w)); n++;
    }
  }
  // loose limestone rocks along the fence
  let sd = 3; const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 110; i++) {
    const side = i % 4, t = rr(); let x, z;
    if (side === 0) { x = F.x0 - 3 - rr() * 10; z = F.z0 + t * (F.z1 - F.z0); } else if (side === 1) { x = F.x1 + 3 + rr() * 12; z = F.z0 + t * (F.z1 - F.z0); } else if (side === 2) { z = F.z1 + 3 + rr() * 12; x = F.x0 + t * (F.x1 - F.x0); } else { z = F.z0 - 3 - rr() * 10; x = F.x0 + t * (F.x1 - F.x0); }
    if (Math.abs(z + 48) < 6 && x < F.x0) continue;
    if (i % 3 === 2) continue; const s = .15 + rr() * .3; I.free('rock', 'rockM', V(x, -s * .15, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rr() * .6, rr() * 6, rr() * .6)), V(s * (1.1 + rr()), s * .7, s)); // limestone rocks (the low-poly blobs read as rocks anyway)
  }
  comp('props', { kind: 'prop', name: 'Trailers, gravel and dirt piles' }); pickBox('props', -138, 0, 22, -130, 4, 54);
  comp('road', { kind: 'road', name: 'Road L458' }); pickBox('road', -158, 0, -200, -142, .5, 200); label('road', 'Road L458', -150, 3, 90, 'minor');

  I.build(scene);
  return { I, H, circuits: W, units, tris: I.tris + greenTris, T };
}
