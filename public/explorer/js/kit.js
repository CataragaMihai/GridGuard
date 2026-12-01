// Building kit: one instanced mesh per (geometry, material) pair keeps draw calls low.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { treeCards } from './textures.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Instancer {
  constructor() { this.geos = {}; this.mats = {}; this.items = {}; this.meshes = {}; }
  geo(k, g) { this.geos[k] = g; return this; }
  mat(k, m) { this.mats[k] = m; return this; }
  add(g, m, matrix) {
    const key = g + '|' + m;
    const arr = (this.items[key] ||= []);
    arr.push(matrix.clone());
    return { key, i: arr.length - 1 };
  }
  // base-anchored box: (x, y0, z) is the centre of the bottom face
  box(m, x, y0, z, sx, sy, sz, ry = 0) {
    _q.setFromAxisAngle(UP, ry); _s.set(sx, sy, sz); _p.set(x, y0, z);
    return this.add('box', m, _m.compose(_p, _q, _s));
  }
  cyl(m, x, y0, z, r, h, g = 'cyl') {
    _q.identity(); _s.set(r, h, r); _p.set(x, y0, z);
    return this.add(g, m, _m.compose(_p, _q, _s));
  }
  // any base-anchored unit geometry stretched from a to b
  span(g, m, a, b, w, d = w, roll = 0) {
    const dir = _s.subVectors(b, a); const len = dir.length();
    _q.setFromUnitVectors(UP, dir.normalize());
    if (roll) _q.multiply(new THREE.Quaternion().setFromAxisAngle(UP, roll));
    return this.add(g, m, _m.compose(a, _q, new THREE.Vector3(w, len, d)));
  }
  free(g, m, pos, quat, scale) { return this.add(g, m, _m.compose(pos, quat, scale)); }
  build(parent) {
    let tris = 0;
    for (const key in this.items) {
      const [g, m] = key.split('|');
      const list = this.items[key];
      const geo = this.geos[g], mat = this.mats[m];
      if (!geo || !mat) { console.warn('missing', g, m); continue; }
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((mx, i) => im.setMatrixAt(i, mx));
      im.castShadow = mat.userData.noShadow ? false : true;
      im.receiveShadow = true;
      im.name = key;
      im.frustumCulled = false;
      this.meshes[key] = im;
      parent.add(im);
      const idx = geo.index ? geo.index.count : geo.attributes.position.count;
      tris += (idx / 3) * list.length;
    }
    this.tris = tris;
    return this;
  }
  getMatrix(h, out = new THREE.Matrix4()) { return this.meshes[h.key] ? (this.meshes[h.key].getMatrixAt(h.i, out), out) : this.items[h.key][h.i]; }
  setMatrix(h, mx) { const im = this.meshes[h.key]; im.setMatrixAt(h.i, mx); im.instanceMatrix.needsUpdate = true; }
}

// unit geometries anchored at their base (y from 0 to 1)
export function unitGeos(I) {
  const b = new THREE.BoxGeometry(1, 1, 1); b.translate(0, 0.5, 0);
  const c = new THREE.CylinderGeometry(1, 1, 1, 8); c.translate(0, 0.5, 0);
  const c6 = new THREE.CylinderGeometry(1, 1, 1, 6); c6.translate(0, 0.5, 0);
  const cone = new THREE.CylinderGeometry(0, 1, 1, 12); cone.translate(0, 0.5, 0);
  const cone4 = new THREE.CylinderGeometry(0.62, 1, 1, 4); cone4.rotateY(Math.PI / 4); cone4.translate(0, 0.5, 0);
  const sph = new THREE.SphereGeometry(1, 14, 10);
  const hemi = new THREE.SphereGeometry(1, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  I.geo('box', b).geo('cyl', c).geo('cyl6', c6).geo('cone', cone).geo('frust4', cone4).geo('sph', sph).geo('hemi', hemi);
  // lattice members and conductors: open 3-sided prism, 6 triangles
  const m3 = new THREE.CylinderGeometry(1, 1, 1, 3, 1, true); m3.translate(0, .5, 0); I.geo('m3', m3);
  // insulator unit with three sheds; radius 1 = shed radius
  const P = [[.42, 0], [1, .1], [.42, .2], [.42, .33], [1, .43], [.42, .53], [.42, .66], [1, .76], [.42, .86], [.42, 1]];
  I.geo('ins', new THREE.LatheGeometry(P.map(([r, y]) => new THREE.Vector2(r, y)), 5));
  // glass cap-and-pin string unit: four discs
  const D = [[.22, 0]]; for (let k = 0; k < 4; k++) { const y = k * .25; D.push([1, y + .13], [.22, y + .22]); } D.push([.22, 1]);
  I.geo('disc', new THREE.LatheGeometry(D.map(([r, y]) => new THREE.Vector2(r, y)), 4)); // 4 sides: strings are thin; keeps the budget
  I.geo('sphLo', new THREE.IcosahedronGeometry(1, 0)); I.geo('blob', new THREE.IcosahedronGeometry(1, 0));
  // smooth deterministic bumps, so shared vertices move together (no cracks)
  const bump = (x, y, z) => .1 * Math.sin(3.1 * x + 1.7 * z + .3) * Math.cos(2.3 * z - 1.1 * x + 2.1 * y) + .06 * Math.sin(7.3 * x + 5.1 * z + 2 + 3 * y) + .035 * Math.sin(13 * (x - z) + 9 * y);
  // lumpy half-dome for dirt, gravel and rubble piles; UVs projected from above
  { const m = new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2), p = m.attributes.position, uv = m.attributes.uv;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + bump(x, y, z) * (.4 + y); p.setXYZ(i, x * f, y * (1 + bump(z, x, y) * .8), z * f); uv.setXY(i, x * f * .5 + .5, z * f * .5 + .5); }
    m.computeVertexNormals(); I.geo('mound', m); }
  // faceted rock / concrete chunk
  { const r = new THREE.IcosahedronGeometry(1, 1), p = r.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + 2.4 * bump(x * 1.7, y * 1.7, z * 1.7); p.setXYZ(i, x * f, y * f, z * f); }
    r.computeVertexNormals(); r.translate(0, .35, 0); I.geo('rock', r); }
  const ty = new THREE.TorusGeometry(.42, .15, 10, 24); ty.rotateX(Math.PI / 2); ty.translate(0, .15, 0); I.geo('tyre', ty);
  const tor = new THREE.TorusGeometry(1, .07, 5, 18); tor.rotateX(Math.PI / 2); I.geo('torus', tor);
  // shallow parabolic dish, opening upwards (+y), radius 1, both sides visible
  { const pts = []; for (let i = 0; i <= 8; i++) { const r = i / 8; pts.push(new THREE.Vector2(r, .28 * r * r)); } I.geo('dish', new THREE.LatheGeometry(pts, 20)); }
}

// sagging conductor between two points
export function catenary(a, b, sag, n = 16) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = new THREE.Vector3().lerpVectors(a, b, t);
    p.y -= 4 * sag * t * (1 - t);
    pts.push(p);
  }
  return pts;
}

// Registry of named components: metadata, pick boxes, labels
export const REG = { comps: {}, picks: [], labels: [] };
export function comp(id, meta) { REG.comps[id] = Object.assign({ id }, meta); return id; }
export function pickBox(id, x0, y0, z0, x1, y1, z1) {
  REG.picks.push({ id, box: new THREE.Box3(new THREE.Vector3(Math.min(x0, x1), y0, Math.min(z0, z1)), new THREE.Vector3(Math.max(x0, x1), y1, Math.max(z0, z1))) });
}
export function label(id, text, x, y, z, group = 'main') { REG.labels.push({ id, text, pos: new THREE.Vector3(x, y, z), group }); }

export const V = (x, y, z) => new THREE.Vector3(x, y, z);

// matrix for a base-anchored unit geometry stretched from a to b (same as Instancer.span)
export function spanMatrix(a, b, w, d = w, out = new THREE.Matrix4()) {
  const dir = new THREE.Vector3().subVectors(b, a); const len = dir.length();
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize());
  return out.compose(a, q, new THREE.Vector3(w, len, d));
}

// ---------- late-autumn trees ----------
// A few grown templates per kind (tapered bark branches, three levels deep), then instanced with a random turn and size.
// The fine twigs at the branch tips are cut-out cards, and some tips keep a few dry leaves.
const KIND = { round: { trunk: .45, r: .035, n0: 4, k0: .6, s0: .7, s: .5, deep: 3 }, poplar: { trunk: .85, r: .028, n0: 7, k0: .42, s0: .28, s: .3, deep: 3 }, bush: { trunk: .3, r: .018, n0: 5, k0: .75, s0: .9, s: .55, deep: 2 } };
let TPL = null;
function treeKit() {
  if (TPL) return TPL;
  let sd = 1; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647, U = new THREE.Vector3(0, 1, 0);
  const grow = (kind, seed) => {
    sd = seed; const K = KIND[kind], bark = [], twig = [], leaf = [];
    const seg = (a, b, r0, r1, sides) => { const g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), sides, 1, sides < 5); g.translate(0, a.distanceTo(b) / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(U, b.clone().sub(a).normalize())); g.translate(a.x, a.y, a.z); bark.push(g); };
    // a crossed pair of cards whose bottom edge sits on point p and that grow along dir (the twigs are drawn up from the card's bottom edge)
    const card = (p, dir, size, list) => { const q = new THREE.Quaternion().setFromUnitVectors(U, dir); for (let k = 0; k < 2; k++) { const g = new THREE.PlaneGeometry(size, size).translate(0, size / 2, 0); g.rotateY(k * Math.PI / 2 + r() * 1.5); g.applyQuaternion(q); g.translate(p.x, p.y, p.z); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); list.push(g); } };
    const branch = (p, dir, len, rad, d) => {
      const end = p.clone().addScaledVector(dir, len), tip = rad * (d === 0 ? .5 : .6); seg(p, end, rad, tip, d === 0 ? 6 : d === 1 ? 5 : 3);
      if (d === K.deep) { const sz = len * (kind === 'bush' ? 2 : 1.6); card(end.clone().addScaledVector(dir, -len * .35), dir, sz, twig); if (r() < (kind === 'poplar' ? .15 : .3)) card(end.clone().addScaledVector(dir, -len * .1), dir, len * 1.3, leaf); return; }
      const n = d === 0 ? K.n0 : 3, u = new THREE.Vector3(1, 0, 0).cross(dir); if (u.lengthSq() < 1e-4) u.set(0, 0, 1); u.normalize(); const w = dir.clone().cross(u);
      for (let k = 0; k < n; k++) {
        // the first child carries on from the parent's tip, so no branch ends in a flat stub
        const lead = k === 0 && kind !== 'bush', t = lead ? .97 : d === 0 ? (kind === 'poplar' ? .25 + .7 * k / n : kind === 'bush' ? .05 + .3 * r() : .55 + .4 * r()) : .45 + .5 * r();
        const sp = (d === 0 ? K.s0 : K.s) * (lead ? .3 : .75 + r() * .5), az = (k / n) * 6.283 + r() * 1.2;
        const nd = dir.clone().multiplyScalar(Math.cos(sp)).addScaledVector(u, Math.cos(az) * Math.sin(sp)).addScaledVector(w, Math.sin(az) * Math.sin(sp)); nd.y += kind === 'poplar' ? .2 : .12; nd.normalize();
        branch(p.clone().lerp(end, t), nd, len * (d === 0 ? K.k0 : .7) * (.8 + r() * .4), lead ? tip : rad * (d === 0 ? .45 : .55), d + 1);
      }
    };
    branch(new THREE.Vector3(), U.clone(), K.trunk, K.r, 0);
    return { bark: mergeGeometries(bark), twig: mergeGeometries(twig), leaf: leaf.length ? mergeGeometries(leaf) : null };
  };
  const C = treeCards();
  const keepUp = m => { m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize( vNormal );'); }; return m; }; // cards: no dark backs
  TPL = {
    tpl: { round: [11, 23, 37].map(s => grow('round', s)), poplar: [51, 67].map(s => grow('poplar', s)), bush: [71, 89].map(s => grow('bush', s)) },
    bark: new THREE.MeshStandardMaterial({ color: 0x6f665c, roughness: 1 }),
    twig: keepUp(new THREE.MeshStandardMaterial({ map: C.twigs, alphaTest: .35, side: THREE.DoubleSide, roughness: 1 })),
    leaf: keepUp(new THREE.MeshStandardMaterial({ map: C.leaves, alphaTest: .4, side: THREE.DoubleSide, roughness: 1 })),
    fruit: keepUp(new THREE.MeshStandardMaterial({ map: C.fruit, alphaTest: .35, side: THREE.DoubleSide, roughness: 1 })),
  };
  return TPL;
}

// list: [x, z, height, kind] with kind 'round', 'poplar' or 'bush'. Returns a Group (userData.tris = triangle count).
export function buildTrees(list, seed = 1) {
  const K = treeKit(); let sd = seed; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const groups = new Map(); let tris = 0;
  for (const [x, z, h, kind] of list) {
    const set = K.tpl[kind], t = set[(r() * set.length) | 0], k = h * (.9 + r() * .2);
    if (!groups.has(t)) groups.set(t, []);
    groups.get(t).push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.283), new THREE.Vector3(k, h, k)));
  }
  const g = new THREE.Group();
  for (const [t, mats] of groups) for (const [geo, mat, shadow] of [[t.bark, K.bark, true], [t.twig, K.twig, false], [t.leaf, K.leaf, false]]) {
    if (!geo) continue; const im = new THREE.InstancedMesh(geo, mat, mats.length); mats.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false; g.add(im); tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3 * mats.length;
  }
  g.userData.tris = tris; return g;
}

// Orchard: small bare fruit trees as crossed cut-out cards. pts: [x, z, height]
export function orchardTrees(pts) {
  const K = treeKit(), q = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), b = q.clone().rotateY(Math.PI / 2);
  const geo = mergeGeometries([q, b]); geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(geo.attributes.position.count).fill([0, 1, 0]).flat(), 3));
  const im = new THREE.InstancedMesh(geo, K.fruit, pts.length), m = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  pts.forEach(([x, z, h], i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(x, 0, z), Q.setFromAxisAngle(Y, (i * 2.399) % 6.283), new THREE.Vector3(h * .9, h, h * .9))));
  im.receiveShadow = true; im.frustumCulled = false; im.userData.tris = 4 * pts.length; return im;
}
