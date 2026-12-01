// Stage 3: power flow, switching, demos, data network, the attack and GridGuard.
// MW values follow the GridGuard demo (line B ≈ 369 MW); ratings are assumed for illustration.
import * as THREE from 'three';
import { L } from './world.js';
import { spanMatrix, V, comp, pickBox, label, buildTrees } from './kit.js';
import { VULNS } from './info.js';
import { cityTextures, worldMapped, roomTextures } from './textures.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
const mobile = matchMedia('(pointer: coarse)').matches || innerWidth < 700;

// Numbers follow the GridGuard website's DC power flow (app/src/sim, calibrated to Moldelectrica's snapshot), at the CHI bus:
// line B (VLC–CHI 400 kV) 369 MW in; line C (CERS–CHI 330 kV, limit 210 MW) 24 MW out in normal operation, 263 MW in (125%)
// once B is opened; lines D and E stand for the 330 kV link to Strășeni (180 MW out, split over two circuits); the city's
// 110 kV side takes the rest, 165 MW (Chișinău uses ~300 MW, CET-2 in town makes ~154 MW). After C trips the website's cascade
// sheds 358 MW and Chișinău keeps 32% of its supply (CERS–CHI trips, then two 110 kV ties).
const RATING = { B: 1000, C: 210, D: 600, E: 600, T: 400, bus: 1500, AT: 1000, F: 160 };
const LOAD = { T: 165, D: 90, E: 90 };
const OVER = { C: 263, D: 87, E: 87 }; // line B open: line C carries 263 MW in, Strășeni 174 MW out (website)
export const CITY_KEPT = .32; // share of Chișinău still supplied after the cascade (website)

export function createSim(scene, world, renderer) {
  const S = {
    flowsOn: true, dataOn: false, gg: false, cut: false, vulnOn: false, earthOn: false,
    cb: { cb400: true, lineC: true, lineD: true, lineE: true }, src: { B: true, C: true },
    F: {}, live: true, overT: 0, tamper: false, level4: false, cmd: null, tags: {}, log: [],
    checks: null, onChange: () => {}, toast: () => {}, attackStep: 0,
  };
  const dpr = renderer.getPixelRatio();
  const groups = { gg: new THREE.Group(), interior: new THREE.Group(), vuln: new THREE.Group(), earth: new THREE.Group(), city: new THREE.Group() };
  for (const k in groups) scene.add(groups[k]);
  groups.gg.visible = groups.interior.visible = groups.vuln.visible = groups.earth.visible = false;

  // ---------- power flow model ----------
  function solve() {
    const b = S.cb.cb400 && S.src.B, c = S.cb.lineC && S.src.C;
    const D = S.cb.lineD ? LOAD.D : 0, E = S.cb.lineE ? LOAD.E : 0, load = LOAD.T + D + E;
    let B = 0, C = 0, d = D, e = E;
    // C is positive into the station. Both in: B carries the station, C sends 24 MW on to CERS.
    if (b && c) { C = -24; B = load - C; } else if (b) B = load; else if (c) { d = S.cb.lineD ? OVER.D : 0; e = S.cb.lineE ? OVER.E : 0; C = OVER.C; }
    S.live = b || c;
    S.F = { B, C, D: S.live ? d : 0, E: S.live ? e : 0, T: S.live ? LOAD.T : 0, bus: Math.abs(B) + Math.abs(C), AT: B, F: S.live ? LOAD.T / 3 : 0 };
    S.shownB = S.tamper ? 0 : S.F.B;
    S.onChange();
  }

  // ---------- particles along conductors ----------
  const lanes = [];
  function lane(c, key, sign, rating) {
    const paths = (world.circuits[c] || []).map(pts => { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1])); return { pts, cum, len: cum[cum.length - 1] }; });
    lanes.push({ c, key, sign, rating, paths });
  }
  lane('lineB', 'B', 1, RATING.B); lane('lineBfar', 'B', -1, RATING.B); lane('bay400', 'B', 1, RATING.B);
  lane('at400', 'AT', 1, RATING.AT); lane('at330', 'AT', 1, RATING.AT);
  lane('bus1', 'bus', -1, RATING.bus); lane('bus2', 'bus', -1, RATING.bus);
  lane('lineC', 'C', -1, RATING.C); lane('lineCfar', 'C', -1, RATING.C);
  lane('lineD', 'D', 1, RATING.D); lane('lineDfar', 'D', 1, RATING.D); lane('lineE', 'E', 1, RATING.E); lane('lineEfar', 'E', 1, RATING.E);
  lane('tr330', 'T', -1, RATING.T); lane('inc110', 'T', 1, RATING.T); lane('bus110', 'T', 1, RATING.T);
  lane('feed0', 'F', 1, RATING.F); lane('feed1', 'F', 1, RATING.F); lane('feed2', 'F', 1, RATING.F);
  // Flow view: one thin screen-space line per conductor with short comets running along it.
  // Line width is in pixels, so far lines stay as thin as near ones (the old fixed-size dots piled into beads).
  // Distances continue along chained wires, so a comet runs through a whole bay instead of restarting at every joint.
  const flowRes = new THREE.Vector2(innerWidth, innerHeight);
  addEventListener('resize', () => flowRes.set(innerWidth, innerHeight));
  const flows = {};
  for (const ln of lanes) {
    const f = flows[ln.key] ||= { pos: [], dist: [], rating: ln.rating };
    let prevEnd = null, off = 0;
    for (const p of ln.paths) {
      if (!prevEnd || prevEnd.distanceTo(p.pts[0]) > .5) off = 0;
      for (let i = 0; i < p.pts.length - 1; i++) {
        const a = p.pts[i], b = p.pts[i + 1];
        f.pos.push(a.x, a.y + .12, a.z, b.x, b.y + .12, b.z);
        f.dist.push(ln.sign * (off + p.cum[i]), ln.sign * (off + p.cum[i + 1]));
      }
      off += p.len; prevEnd = p.pts[p.pts.length - 1];
    }
  }
  const flowFrag = s => 'uniform float uPhase, uDir;\n' + s.replace('vec4 diffuseColor = vec4( diffuse, alpha );',
    `float g = fract( ( vLineDistance * uDir - uPhase ) / 28.0 );
      float head = smoothstep( 0.66, 1.0, g ) * ( 1.0 - smoothstep( 0.97, 1.0, g ) );
      alpha *= max( 0.12, head );
      vec4 diffuseColor = vec4( mix( diffuse, vec3( 1.0 ), head * head * 0.45 ), alpha );`);
  for (const key in flows) {
    const f = flows[key], g = new LineSegmentsGeometry().setPositions(f.pos);
    const d = new THREE.InstancedInterleavedBuffer(new Float32Array(f.dist), 2, 1);
    g.setAttribute('instanceDistanceStart', new THREE.InterleavedBufferAttribute(d, 1, 0)); g.setAttribute('instanceDistanceEnd', new THREE.InterleavedBufferAttribute(d, 1, 1));
    // dashed only to get vLineDistance; the dash itself never discards (gap 0, dash huge)
    const m = new LineMaterial({ linewidth: mobile ? 2.2 : 2.6, transparent: true, depthWrite: false, dashed: true, dashSize: 1e6, gapSize: 0, toneMapped: false, fog: false });
    m.resolution = flowRes; m.uniforms.uPhase = { value: 0 }; m.uniforms.uDir = { value: 1 }; m.onBeforeCompile = sh => { sh.fragmentShader = flowFrag(sh.fragmentShader); };
    const o = new LineSegments2(g, m); o.renderOrder = 5; o.frustumCulled = false; scene.add(o);
    Object.assign(f, { o, m });
  }
  const dotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.45, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
  const COOL = new THREE.Color(0x46c4ff), WARM = new THREE.Color(0xffb020), HOT = new THREE.Color(0xff3b2a);
  function at(path, s, out, hint = 0) {
    const { pts: P, cum } = path; let i = Math.min(hint, cum.length - 2);
    while (i > 0 && cum[i] > s) i--; while (i < cum.length - 2 && cum[i + 1] < s) i++;
    const t = (s - cum[i]) / Math.max(1e-6, cum[i + 1] - cum[i]); out.lerpVectors(P[i], P[i + 1], Math.min(1, Math.max(0, t))); return i;
  }
  const _p = new THREE.Vector3();
  function updateParticles(dt) {
    for (const key in flows) {
      const f = flows[key], v = S.flowsOn ? (S.F[key] || 0) : 0, mw = Math.abs(v);
      f.o.visible = mw > 0; if (!f.o.visible) continue;
      f.m.uniforms.uDir.value = v < 0 ? -1 : 1; // negative flow: the comets run the other way
      f.m.uniforms.uPhase.value += (4 + mw / 28) * dt;
      const r = mw / f.rating; f.m.color.copy(r < .8 ? COOL : r <= 1 ? WARM : HOT);
    }
  }

  // ---------- overlays: glowing tubes along whole circuits ----------
  function glowTube(circs, color, r = .22) {
    const geos = []; for (const c of circs) for (const P of world.circuits[c] || []) geos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), Math.max(2, P.length), r, 4, false));
    const g = mergeAll(geos); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .0, depthWrite: false, toneMapped: false, fog: false }));
    m.renderOrder = 4; m.visible = false; scene.add(m); return m;
  }
  function mergeAll(geos) {
    let n = 0, ni = 0; for (const g of geos) { n += g.attributes.position.count; ni += g.index.count; }
    const pos = new Float32Array(n * 3), idx = new Uint32Array(ni); let o = 0, oi = 0;
    for (const g of geos) { pos.set(g.attributes.position.array, o * 3); const id = g.index.array; for (let i = 0; i < id.length; i++) idx[oi + i] = id[i] + o; o += g.attributes.position.count; oi += id.length; g.dispose(); }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setIndex(new THREE.BufferAttribute(idx, 1)); return out;
  }
  const glowC = glowTube(['lineC', 'lineCfar'], 0xff3b2a, .3), glowB = glowTube(['lineB', 'lineBfar', 'bay400'], 0x66d9ff, .3);

  // ---------- data network: trench routes, building, dispatch ----------
  const Bd = L.building, RTU = V(-96, 1.6, -66.5), GGC = V(-87.5, 1.6, -70.5), MAST = V(Bd.x1 - 3, Bd.h + 9, Bd.z0 + 2), DISPATCH = V(-700, 90, -620);
  const tail = [[-70, -18.5], [-70, -57.5], [-82, -57.5], [-84, -60.5]];
  const R = {
    k400: [[88, 52.4], [88, 51], [95, 51], [95, -18.5], ...tail], kbank: [[93.2, 28], [95, 28], [95, -18.5], ...tail],
    kat: [[57, -19.9], [57, -18.5], ...tail], ktr: [[-36, -19.9], [-36, -18.5], ...tail], kcpl: [[14, -19.9], [14, -18.5], ...tail],
    klineC: [[89, -58.9], [89, -57.5], [-82, -57.5], [-84, -60.5]], klineD: [[37, -58.9], [37, -57.5], [-82, -57.5], [-84, -60.5]],
    klineE: [[-11, -58.9], [-11, -57.5], [-82, -57.5], [-84, -60.5]], k110: [[-95, 32.4], [-95, 31], [-70, 31], [-70, -57.5], [-82, -57.5], [-84, -60.5]],
  };
  const mkPath = (P3) => { const cum = [0]; for (let i = 1; i < P3.length; i++) cum.push(cum[i - 1] + P3[i].distanceTo(P3[i - 1])); return { pts: P3, cum, len: cum[cum.length - 1] }; };
  const routes = {};
  for (const k in R) routes[k] = mkPath([...R[k].map(([x, z]) => V(x, .45, z)), V(RTU.x, RTU.y, RTU.z)]);
  routes.uplink = mkPath([V(RTU.x, RTU.y, RTU.z), V(-84, 4.8, -72), MAST, V(-300, 70, -330), DISPATCH]);
  routes.cmd = mkPath([...routes.uplink.pts.slice().reverse(), ...routes.k400.pts.slice().reverse().slice(1), V(72.6, .9, 47), V(72.6, 1.6, 47)]);
  // GridGuard's independent channel: own CT core + PMU at the bay, own fiber
  const PMU = V(88.9, 1.2, 53.2);
  routes.ggfib = mkPath([V(72.4, 6.5, L.b400.zCT), V(72.4, 1, L.b400.zCT), V(88.9, .9, 53.6), PMU, V(96.2, .6, 52.2), V(96.2, .6, -17.3), V(-68.8, .6, -17.3), V(-68.8, .6, -56.3), V(-84, .6, -56.3), V(-86, 1.2, -69), GGC]);
  routes.farend = mkPath([V(80, 60, 900), V(72, 40, 150), V(72, 30, 100), V(-60, 30, -40), GGC]);
  const tubeFor = (route, color, r) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(route.pts, false, 'catmullrom', 0), route.pts.length * 6, r, 5, false), new THREE.MeshBasicMaterial({ color, toneMapped: false })); return m; };
  const dataLines = new THREE.Group(); scene.add(dataLines); dataLines.visible = false;
  for (const k in R) dataLines.add(tubeFor(routes[k], 0x14a6a0, .09));
  { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(new THREE.CatmullRomCurve3(routes.uplink.pts).getPoints(60)), new THREE.LineDashedMaterial({ color: 0x14a6a0, dashSize: 6, gapSize: 4, fog: false })); l.computeLineDistances(); dataLines.add(l); }
  groups.gg.add(tubeFor(routes.ggfib, 0x1fbf62, .13));
  { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(routes.farend.pts.slice(0, 3)), new THREE.LineDashedMaterial({ color: 0x1fbf62, dashSize: 5, gapSize: 4, fog: false })); l.computeLineDistances(); groups.gg.add(l); }
  // data packets
  const packets = []; const MAXP = 260;
  const dPos = new Float32Array(MAXP * 3), dCol = new Float32Array(MAXP * 3);
  const dGeo = new THREE.BufferGeometry(); dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3)); dGeo.setAttribute('color', new THREE.BufferAttribute(dCol, 3));
  const dPts = new THREE.Points(dGeo, new THREE.PointsMaterial({ size: 9 * dpr, sizeAttenuation: false, vertexColors: true, map: dotTex, transparent: true, depthTest: false, toneMapped: false, fog: false }));
  dPts.frustumCulled = false; dPts.renderOrder = 8; scene.add(dPts);
  const TEAL = new THREE.Color(0x2fe0d0), RED = new THREE.Color(0xff3b2a), GREEN = new THREE.Color(0x3cff8a), YEL = new THREE.Color(0xffe14a), WHITE = new THREE.Color(0xffffff);
  function send(route, color, speed = 30, done) { if (packets.length < MAXP) packets.push({ r: routes[route] || route, s: 0, v: speed, color, done, seg: 0 }); }
  let dataClock = 0;
  function updatePackets(dt) {
    dataClock += dt;
    if (dataClock > .7) {
      dataClock = 0;
      if (S.dataOn) { for (const k in R) if (Math.random() < .55) send(k, k === 'k400' && S.tamper ? RED : TEAL, 28); if (Math.random() < .6) send('uplink', S.tamper ? RED : TEAL, routes.uplink.len / 4); }
      if (S.gg) { send('ggfib', GREEN, 34); if (Math.random() < .5) send('farend', GREEN, routes.farend.len / 3); }
    }
    for (let i = packets.length - 1; i >= 0; i--) { const q = packets[i]; q.s += q.v * dt; if (q.s >= q.r.len) { packets.splice(i, 1); q.done && q.done(); } }
    for (let k = 0; k < MAXP; k++) { const q = packets[k]; if (!q) { dPos[k * 3 + 1] = -999; continue; } q.seg = at(q.r, q.s, _p, q.seg); dPos.set([_p.x, _p.y, _p.z], k * 3); dCol.set([q.color.r, q.color.g, q.color.b], k * 3); }
    dGeo.setDrawRange(0, packets.length); // unused slots sit at y = -999 and, with depthTest off, showed as a black dot from above
    dGeo.attributes.position.needsUpdate = true; dGeo.attributes.color.needsUpdate = true;
  }

  // ---------- transient effects ----------
  const fx = [];
  const addMesh = (geo, color, opacity = 1, blend = THREE.AdditiveBlending) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: blend, depthWrite: false, toneMapped: false, fog: false })); m.renderOrder = 9; scene.add(m); return m; };
  const sphG = new THREE.SphereGeometry(1, 12, 8), ringG = new THREE.RingGeometry(.85, 1, 40);
  function flash(p, color = 0xbfe6ff, size = 1.6, dur = .35) { const m = addMesh(sphG, color); m.position.copy(p); fx.push({ t: 0, dur, up: k => { m.scale.setScalar(size * (.4 + k)); m.material.opacity = 1 - k; }, end: () => { scene.remove(m); m.material.dispose(); } }); }
  function ring(p, color = 0xffe14a, max = 14, dur = 1.2) { const m = addMesh(ringG, color); m.rotation.x = -Math.PI / 2; m.position.copy(p); m.position.y = .15; fx.push({ t: 0, dur, up: k => { m.scale.setScalar(1 + max * k); m.material.opacity = 1 - k; }, end: () => { scene.remove(m); m.material.dispose(); } }); }
  // lightning bolt: a bright core, a soft glow around it and a few side forks; a double flash, readable from a few hundred metres
  function bolt(to, dur = 1) {
    const zig = (a, b, n, j) => { const P = [a.clone()]; for (let i = 1; i < n; i++) { const t = i / n; P.push(V(a.x + (b.x - a.x) * t + (Math.random() - .5) * j, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t + (Math.random() - .5) * j)); } P.push(b.clone()); return P; };
    const P = zig(V(to.x + 30, 160, to.z - 20), to, 16, 10), parts = [];
    const tube = (pts, r, c, op) => { const m = addMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', .1), pts.length * 4, r, 5), c, op); parts.push([m, op]); };
    tube(P, 1, 0xffffff, 1); tube(P, 3.2, 0xb9d4ff, .35);
    for (let k = 0; k < 3; k++) { const i = 3 + ((Math.random() * 8) | 0), a = P[i], e = a.clone().add(V((Math.random() - .5) * 40, -18 - Math.random() * 25, (Math.random() - .5) * 40)); tube(zig(a, e, 6, 6), .5, 0xe8f0ff, .9); }
    fx.push({ t: 0, dur, up: k => { const on = k < .12 || (k > .22 && k < .4) ? 1 : Math.max(0, .5 * (1 - k)); parts.forEach(([m, op]) => m.material.opacity = op * on); }, end: () => parts.forEach(([m]) => { scene.remove(m); m.geometry.dispose(); m.material.dispose(); }) });
    skyFlash(dur * .6);
  }
  let hemi = null; scene.traverse(o => { if (o.isHemisphereLight) hemi = o; });
  function skyFlash(dur) { if (!hemi) return; const base = hemi.userData.base ??= hemi.intensity; fx.push({ t: 0, dur, up: k => { hemi.intensity = base * (1 + 4 * (1 - k) * (k < .2 || (k > .3 && k < .45) ? 1 : .2)); }, end: () => { hemi.intensity = base; } }); }
  // a glowing pulse travelling along a conductor path
  function pulse(path, color, speed, from = 0, to = path.len, size = .9, onEnd) {
    const m = addMesh(sphG, color); m.scale.setScalar(size); let s = from; const dir = Math.sign(to - from);
    fx.push({ t: 0, dur: Math.abs(to - from) / speed, up: k => { s = from + (to - from) * k; at(path, s, m.position); }, end: () => { scene.remove(m); m.material.dispose(); onEnd && onEnd(); } });
  }
  const after = (sec, fn) => fx.push({ t: 0, dur: sec, up: () => {}, end: fn });
  function updateFx(dt) { for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.t += dt; const k = Math.min(1, f.t / f.dur); f.up(k); if (k >= 1) { fx.splice(i, 1); f.end(); } } }

  // ---------- switching ----------
  const poles = id => world.H.breakers[id] || [];
  function breaker(id, closed, why) {
    if (S.cb[id] === closed) return;
    S.cb[id] = closed;
    for (const p of poles(id)) { const c = V(p.x, p.y, p.z); flash(c, closed ? 0xbfe6ff : 0x9fd6ff, 1.4 * p.s, .3); if (!closed) for (const d of [-1, 1]) flash(V(p.x + (p.axis === 'x' ? d * 2.2 * p.s : 0), p.y, p.z + (p.axis === 'z' ? d * 2.2 * p.s : 0)), 0xffffff, .9 * p.s, .25); }
    const p0 = poles(id)[1] || poles(id)[0];
    if (p0) { if (closed) delete S.tags[id]; else S.tags[id] = { pos: V(p0.x, p0.y + 3, p0.z), text: 'OPEN', cls: 'open' }; }
    if (why) S.log.push(why);
    solve();
  }
  const dsAng = {};
  function disconnector(id, open) { dsAng[id] ??= { a: 0, t: 0 }; dsAng[id].t = open ? Math.PI / 2 : 0; }
  const _m4 = new THREE.Matrix4();
  function updateDs(dt) {
    for (const id in dsAng) {
      const d = dsAng[id]; if (Math.abs(d.a - d.t) < 1e-3) continue;
      d.a += Math.sign(d.t - d.a) * Math.min(Math.abs(d.t - d.a), dt * 1.2);
      for (const b of world.H.blades[id] || []) {
        const rot = v => { const x = v.x - b.c.x, z = v.z - b.c.z, c = Math.cos(d.a), s = Math.sin(d.a); return V(b.c.x + x * c - z * s, v.y, b.c.z + x * s + z * c); };
        world.I.setMatrix(b.h, spanMatrix(rot(b.a), rot(b.b), .14, .14, _m4));
      }
    }
  }

  // ---------- city to the west: lights that go out ----------
  // Blackout wave: lights change state behind a front that runs west from the city substation (x ≈ −300), staggered per street row.
  // Inside the dark region the lights are off; the region grows and shrinks in update().
  // Going dark, a ~90 m band ahead of the front flickers first: random on/off per window cell and lamp, getting worse as the front nears.
  // Dark region = x between uLo and uHi. Blackout: uHi sits east of the city and uLo runs west, stopping where the website's
  // 32% of the city stays supplied (CET-2). Restore: uHi runs west after it, so power returns from the substation side.
  const WAVE = { uLo: { value: 1e4 }, uHi: { value: 1e4 }, uFlick: { value: 0 }, uTime: { value: 0 } };
  const CITY_X = [-582, -318], DARK_STOP = CITY_X[1] - (1 - CITY_KEPT) * (CITY_X[1] - CITY_X[0]);
  const waveify = mat => {
    const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
    mat.customProgramCacheKey = () => key() + 'wave';
    mat.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(mat, sh, r);
      Object.assign(sh.uniforms, WAVE);
      sh.vertexShader = 'varying vec3 vWave;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wv = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          wv = instanceMatrix * wv;
        #endif
        vWave = ( modelMatrix * wv ).xyz;`);
      sh.fragmentShader = 'uniform float uLo, uHi, uFlick, uTime; varying vec3 vWave;\n' + sh.fragmentShader.replace('#include <lights_fragment_begin>', `float wj = fract( sin( floor( vWave.z / 90.0 ) * 12.9898 ) * 43758.5453 );
        float lo = uLo + wj * 40.0, hi = uHi + wj * 40.0, ahead = vWave.x - lo;
        float wk = 1.0 - step( lo, vWave.x ) * step( vWave.x, hi );
        if ( uFlick > .5 && ahead < 0.0 ) {
          float band = 1.0 - smoothstep( 0.0, 90.0, -ahead );
          vec3 cell = floor( vWave / vec3( 6.0, 3.0, 6.0 ) );
          float h = fract( sin( dot( cell, vec3( 12.99, 78.23, 37.71 ) ) ) * 43758.55 );
          float n = fract( sin( h * 91.7 + floor( uTime * ( 9.0 + 9.0 * h ) ) * 3.17 ) * 43758.55 );
          wk *= mix( 1.0, step( band * .9, n ) * ( .45 + .55 * n ), band );
        }
        totalEmissiveRadiance *= wk;
        #include <lights_fragment_begin>`);
    };
    return mat;
  };
  {
    const CT = cityTextures(), cityMat = worldMapped(new THREE.MeshStandardMaterial({ color: 0xffffff, map: CT.day, emissive: 0xffffff, emissiveMap: CT.lit, emissiveIntensity: .8, roughness: .9 }), 1 / 24, '.3, .3, .31');
    // Soviet-style microdistricts on a street grid: 3 x 5 cells, 60 x 69 m, 21 m streets. Edges sit on 3 m so window rows and columns line up.
    const B = [], CX = [-561, -480, -399], CZ = [-222, -132, -42, 48, 138], pat = ['slabs', 'court', 'towers', 'slabs', 'court', 'slabs', 'towers', 'court', 'slabs', 'court', 'slabs', 'towers', 'court', 'slabs', 'slabs'];
    const add = (x0, z0, w, d, fl) => B.push([x0 + w / 2, z0 + d / 2, w, 3 * fl, d]);
    CX.forEach((x0, i) => CZ.forEach((z0, j) => {
      const k = i * 5 + j, p = pat[k], hi = (i + j) % 2 ? 9 : 5;
      if (p === 'slabs') { add(x0 + 3, z0 + 3, 12, 63, hi); add(x0 + 45, z0 + 3, 12, 63, hi === 9 ? 5 : 9); }
      else if (p === 'court') { add(x0, z0, 60, 12, 9); add(x0, z0 + 21, 12, 48, 5); add(x0 + 33, z0 + 30, 27, 12, 5); }
      else { [[6, 6], [36, 6], [6, 42], [36, 42]].forEach(([dx, dz], q) => add(x0 + dx, z0 + dz, 18, 18, q % 3 ? 16 : 12)); }
    }));
    S.cityBlocks = B; // the schematic draws these as pads
    const n = B.length, blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), cityMat, n);
    const win = [], mtr = []; let sd = 11; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    B.forEach(([x, z, w, h, d], i) => {
      blocks.setMatrixAt(i, new THREE.Matrix4().compose(V(x, 0, z), new THREE.Quaternion(), V(w, h, d)));
      for (let k = 0; k < 26; k++) { const side = r() > .5 ? 1 : -1, y = 2 + r() * (h - 3); (r() < .16 ? mtr : win).push(x + side * (w / 2 + .2), y, z + (r() - .5) * d); }
    });
    // streets: textured strips (sidewalks, lane markings); junctions on top with zebra crossings. One texture clone per direction for the repeat.
    const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), planeEW = plane.clone().rotateY(Math.PI / 2);
    const SX = [-582, -501, -420, -339], SZ = [-243, -153, -63, 27, 117, 207];
    const sMat = (map, f) => new THREE.MeshStandardMaterial({ map, roughness: .95, polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f });
    const tNS = CT.street, tEW = CT.street.clone(); tNS.repeat.set(1, 471 / 21); tEW.repeat.set(1, 264 / 21); tEW.needsUpdate = true;
    const strips = (geo, map, list, w, d) => { const m = new THREE.InstancedMesh(geo, sMat(map, -2), list.length); list.forEach((c, i) => m.setMatrixAt(i, new THREE.Matrix4().compose(V(c[0], .06, c[1]), new THREE.Quaternion(), V(w, 1, d)))); m.receiveShadow = true; groups.city.add(m); };
    strips(plane, tNS, SX.map(x => [x + 10.5, -7.5]), 21, 471);
    strips(planeEW, tEW, SZ.map(z => [-450, z + 10.5]), 264, 21);
    { const m = new THREE.InstancedMesh(plane, sMat(CT.cross, -3), SX.length * SZ.length); let i = 0;
      SX.forEach(x => SZ.forEach(z => m.setMatrixAt(i++, new THREE.Matrix4().compose(V(x + 10.5, .06, z + 10.5), new THREE.Quaternion(), V(21, 1, 21))))); m.receiveShadow = true; groups.city.add(m); }
    // grass lawns filling each cell (texture by world position), with a slight tone change per cell
    const lawn = new THREE.InstancedMesh(plane, worldMapped(new THREE.MeshStandardMaterial({ color: 0xffffff, map: CT.grass, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 1 / 8), 15); let li = 0;
    CX.forEach(x0 => CZ.forEach(z0 => { lawn.setMatrixAt(li, new THREE.Matrix4().compose(V(x0 + 30, .05, z0 + 34.5), new THREE.Quaternion(), V(60, 1, 69))); lawn.setColorAt(li++, new THREE.Color().setRGB(.86 + r() * .14, .9 + r() * .1, .84 + r() * .12)); }));
    lawn.receiveShadow = true; groups.city.add(lawn);
    // trees along the lawn edges (street trees, placed between the street lights) and a few bushes in the yards, kept clear of the buildings
    { const T = [], free = (x, z, m) => !B.some(([bx, bz, w, , d]) => Math.abs(x - bx) < w / 2 + m && Math.abs(z - bz) < d / 2 + m);
      CX.forEach(x0 => CZ.forEach(z0 => {
        const edge = []; for (const t of [20, 40]) edge.push([x0 + t, z0 + 2.5], [x0 + t, z0 + 66.5]); for (const t of [5, 23, 46, 64]) edge.push([x0 + 2.5, z0 + t], [x0 + 57.5, z0 + t]);
        for (const [x, z] of edge) if (r() < .7 && free(x, z, 3)) T.push([x, z, 7 + r() * 5, r() < .2 ? 'poplar' : 'round']);
        for (let k = 0; k < 4; k++) { const x = x0 + 8 + r() * 44, z = z0 + 8 + r() * 53; if (free(x, z, 2.5)) T.push([x, z, 1.2 + r(), 'bush']); }
      }));
      const g = buildTrees(T, 31); groups.city.add(g); S.cityTreeTris = g.userData.tris; }
    // street lights: 8 m poles on both sidewalks, arm over the kerb, glowing head (goes dark with the city)
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x2c2d2f, emissive: 0xffd9a0, emissiveIntensity: 2.4, roughness: .6 });
    const LP = []; // [x, z, dx, dz]
    SX.forEach(xs => CZ.forEach(z0 => [11.5, 34.5, 57.5].forEach(t => { LP.push([xs + 1, z0 + t, 1, 0], [xs + 20, z0 + t, -1, 0]); })));
    SZ.forEach(zs => CX.forEach(x0 => [10, 30, 50].forEach(t => { LP.push([x0 + t, zs + 1, 0, 1], [x0 + t, zs + 20, 0, -1]); })));
    const bx = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), poles = new THREE.InstancedMesh(bx, new THREE.MeshStandardMaterial({ color: 0x7a7d80, roughness: .7, metalness: .3 }), LP.length * 2), heads = new THREE.InstancedMesh(bx, lampMat, LP.length);
    const q0 = new THREE.Quaternion();
    LP.forEach(([x, z, dx, dz], i) => {
      poles.setMatrixAt(2 * i, new THREE.Matrix4().compose(V(x, 0, z), q0, V(.18, 8, .18)));
      poles.setMatrixAt(2 * i + 1, new THREE.Matrix4().compose(V(x + dx * .9, 7.85, z + dz * .9), q0, V(dx ? 1.8 : .1, .1, dz ? 1.8 : .1)));
      heads.setMatrixAt(i, new THREE.Matrix4().compose(V(x + dx * 1.9, 7.68, z + dz * 1.9), q0, V(dx ? .7 : .32, .18, dz ? .7 : .32)));
    });
    poles.castShadow = heads.castShadow = true; groups.city.add(poles, heads);
    groups.city.add(blocks);
    // lit windows are in the facade texture now; cityLights switches their glow (kept as an object so the attack code stays the same)
    S.cityLights = { _v: true, get visible() { return this._v; }, set visible(v) { if (v === this._v) return; this._v = v; if (v) WAVE.uHi.value = -220; else { WAVE.uLo.value = -220; WAVE.uHi.value = 1e4; } } };
    waveify(cityMat); waveify(lampMat); S.wave = WAVE; // exposed for tests
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(mtr, 3)); mg.setDrawRange(0, 0);
    S.meters = new THREE.Points(mg, new THREE.PointsMaterial({ color: 0xff3b2a, size: 5 * dpr, sizeAttenuation: false, fog: false, toneMapped: false, map: dotTex, transparent: true }));
    S.meterCount = mtr.length / 3; groups.city.add(S.meters);
    label('city', 'Chișinău districts · mock city\nA stand-in for the consumers this station feeds. Buildings and loads are schematic, not real.', -440, 58, 20, 'note'); comp('city', { kind: 'city', name: 'Chișinău (city, schematic)' }); pickBox('city', -582, 0, -243, -318, 50, 228);
  }

  // ---------- control building interior (shown in cut-away) ----------
  {
    const RT = roomTextures();
    const box = (w, h, d, x, y, z, c, e, faces) => {
      const base = new THREE.MeshStandardMaterial({ color: c, roughness: .6, emissive: e || 0, emissiveIntensity: e ? 1.2 : 0 });
      // faces: { index: texture } on BoxGeometry face order +x, -x, +y, -y, +z, -z
      const mat = faces ? [0, 1, 2, 3, 4, 5].map(i => faces[i] ? new THREE.MeshStandardMaterial({ map: faces[i].map || faces[i], roughness: .55, emissive: faces[i].emit ? 0xffffff : 0, emissiveMap: faces[i].emit ? faces[i].map : null }) : base) : base;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), mat); m.position.set(x, y, z); groups.interior.add(m); return m;
    };
    RT.floor.repeat.set((Bd.x1 - Bd.x0) / 1.2, (Bd.z1 - Bd.z0) / 1.2);
    box(Bd.x1 - Bd.x0 - .4, .05, Bd.z1 - Bd.z0 - .4, (Bd.x0 + Bd.x1) / 2, .02, (Bd.z0 + Bd.z1) / 2, 0xffffff, 0, { 2: RT.floor });
    // two rows of protection panels, fronts toward the operator side (south) so they read in the cut-away (layout assumed)
    for (let k = 0; k < 9; k++) { box(.8, 2.2, .6, -110 + k * .9, 0, -72.6, 0xc9cac5, 0, { 4: RT.relay }); box(.8, 2.2, .6, -110 + k * .9, 0, -69.4, 0xc9cac5, 0, { 4: RT.relay }); }
    // cable tray above the panels, running to the RTU
    box(8.6, .06, .5, -106.4, 2.6, -71, 0x8c9096); for (let k = 0; k < 6; k++) box(.04, .4, .04, -110 + k * 1.7, 2.2, -71, 0x8c9096);
    box(.9, 2.2, .7, RTU.x, 0, RTU.z, 0x2c8f8a, 0, { 4: RT.rtu }); box(.9, 2.2, .7, -93.8, 0, -66.5, 0x3a5d8c, 0, { 4: RT.pmu }); box(.9, 2.2, .7, -92.6, 0, -66.5, 0x4a5058, 0, { 4: RT.gw });
    for (let k = 0; k < 6; k++) box(.5, .8, 2.6, -86 + k * .7, 0, -72, 0x2a2c30, 0, { 0: RT.batt, 1: RT.batt });
    // operator desk with three SCADA screens facing the operator (south)
    box(3, .75, 1, -102, 0, -62.2, 0x8a7a66, 0, { 2: RT.wood });
    for (let k = 0; k < 3; k++) { box(.04, .35, .04, -103 + k * .9, .75, -62.5, 0x222222); box(.7, .45, .05, -103 + k * .9, 1.05, -62.5, 0x111111, 0, { 4: { map: RT.scada, emit: true } }); }
    box(.55, .9, .55, -102, 0, -61.2, 0x2d3036);
    const lab = (t, x, y, z) => label('in:' + t, t, x, y, z, 'interior');
    lab('Protection relays', -106.4, 3, -71); lab('RTU (to dispatch)', RTU.x, 3, RTU.z); lab('PMU + GPS clock', -93.8, 3.6, -66.5); lab('Gateway + fiber', -92.6, 3, -64.5); lab('Batteries', -84, 1.8, -72); lab('Operator desk', -102, 2.2, -62);
    const gg = box(1.2, 2.3, .8, GGC.x, 0, GGC.z, 0x1f9d5a, 0x0b3d22); groups.interior.remove(gg); groups.gg.add(gg);
    for (const [id, x, y, z] of [['rtu', RTU.x, 2.2, RTU.z]]) comp(id, { kind: 'rtu', name: 'RTU · remote terminal unit' });
    pickBox('rtu', RTU.x - .5, 0, RTU.z - .4, RTU.x + .5, 2.3, RTU.z + .4);
    comp('relays', { kind: 'relay', name: 'Protection relay panels' }); pickBox('relays', -110.5, 0, -73, -102.5, 2.3, -69);
    comp('pmu', { kind: 'pmu', name: 'PMU and GPS clock' }); pickBox('pmu', -94.3, 0, -67, -93.3, 2.3, -66);
    comp('ggcab', { kind: 'ggcab', name: 'GridGuard cabinet' }); comp('ggrelay', { kind: 'ggrelay', name: 'GridGuard authorization relay · line B breaker' }); comp('ggpmu', { kind: 'ggpmu', name: 'Independent CT core + PMU · line B' });
  }
  // GridGuard hardware at the bay
  {
    const g = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), new THREE.MeshStandardMaterial({ color: 0x1f9d5a, emissive: 0x0d4a28, roughness: .5 })); m.position.set(x, y, z); groups.gg.add(m); return m; };
    for (const p of poles('cb400')) g(.5, .6, .5, p.x + .55, 1.85, p.z);
    g(.7, .9, .5, PMU.x, .2, PMU.z);
    label('gg:relay', 'GridGuard relay', 78.6, 4.2, L.b400.zCB, 'gg'); label('gg:pmu', 'Own CT core + PMU', PMU.x, 3.2, PMU.z, 'gg'); label('gg:cab', 'GridGuard', GGC.x, 7.5, GGC.z, 'gg'); label('gg:far', 'Far-end reading · Vulcănești', 72, 44, 160, 'gg');
  }

  // ---------- vulnerability markers ----------
  const vm = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xff3b2a, toneMapped: false, fog: false }), VULNS.length);
  VULNS.forEach((v, i) => { vm.setMatrixAt(i, new THREE.Matrix4().compose(V(...v.at), new THREE.Quaternion(), V(2, 2.9, 2))); comp('v:' + v.id, { kind: 'vuln', name: v.title, vuln: v }); const [x, y, z] = v.at; pickBox('v:' + v.id, x - 2.2, y - 2.6, z - 2.2, x + 2.2, y + 2.6, z + 2.2); label('v:' + v.id, (v.hw ? 'Hardware · ' : 'Software · ') + v.short, x, y + 2.6, z, 'vuln'); });
  vm.renderOrder = 7; groups.vuln.add(vm);

  // ---------- earth grid (x-ray) ----------
  {
    const P = [], F = L.fence; for (let x = F.x0 + 5; x <= F.x1 - 5; x += 10) P.push(x, .1, F.z0 + 5, x, .1, F.z1 - 5); for (let z = F.z0 + 5; z <= F.z1 - 5; z += 10) P.push(F.x0 + 5, .1, z, F.x1 - 5, .1, z);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xd98a3a, depthTest: false, transparent: true, opacity: .85, fog: false })); m.renderOrder = 6; groups.earth.add(m);
  }

  // ---------- demos ----------
  const P = (c, ...idx) => mkPath(idx.length ? idx.flatMap((i, n) => n ? world.circuits[c][i].slice(1) : world.circuits[c][i]) : world.circuits[c][0]);
  // 400 kV bay, middle phase: path 7 = clamp → trap, 8 = trap → CVT, 9 = CVT → arrester
  const demo = {
    lightning() {
      const span = P('lineBfar', 1), hit = new THREE.Vector3(); at(span, span.len * .35, hit);
      bolt(hit); S.toast('Strike on line B, 100 m outside the fence');
      after(.25, () => { flash(hit, 0xfff2b0, 3, .4); const toTower = P('lineBfar', 1); pulse(toTower, 0xfff2b0, 260, toTower.len * .35, 0, 1.2, () => { const inb = P('lineB', 1); pulse(inb, 0xfff2b0, 260, 0, inb.len, 1.2, () => { const bay = P('bay400', 7, 8, 9); pulse(bay, 0xfff2b0, 120, 0, bay.len, 1.1, () => { const sa = V(72, 8.2, L.b400.zSA); flash(sa, 0xfff2b0, 2.6, .6); pulse(mkPath([sa, V(72, .3, L.b400.zSA)]), 0xfff2b0, 40, 0, 7.9, .9, () => { ring(V(72, 0, L.b400.zSA), 0xffd24a, 18, 1.4); S.toast('Arrester conducted the surge to the earth grid, then closed again'); }); }); }); }); });
    },
    carrier() {
      const far = P('lineBfar', 1), inb = P('lineB', 1), down = P('bay400', 7);
      S.toast('Carrier signal from Vulcănești rides on the middle phase');
      for (let i = 0; i < 4; i++) after(i * .35, () => pulse(far, 0x2fe0d0, 140, far.len, 0, .7, () => pulse(inb, 0x2fe0d0, 70, 0, inb.len, .7, () => pulse(down, 0x2fe0d0, 20, 0, down.len, .7, () => { flash(world.H.traps[0], 0x2fe0d0, 1.8, .4); }))));
      after(4.2, () => { S.toast('The trap blocks it from the bay; the CVT hands it to the carrier terminal'); for (let i = 0; i < 3; i++) after(i * .3, () => send('k400', TEAL, 30)); });
    },
    toggleCb(id) { const open = S.cb[id]; if (!open && dsAng['ds_' + id] && dsAng['ds_' + id].t > 0) { S.toast('Close the disconnector before the breaker'); return; } breaker(id, !open); S.toast(open ? 'Breaker open: no current flows, but the parts are still connected' : 'Breaker closed: the line carries power again'); },
    openDs(id = 'lineD') { const k = 'ds_' + id, o = !(dsAng[k] && dsAng[k].t > 0); if (S.cb[id]) { S.toast('Interlock: open the breaker first. A disconnector cannot break load current.'); const p = poles(id)[1]; flash(V(p.x, 6.5, L.north.zDS), 0xff3b2a, 2, .5); return; } disconnector(k, o); S.toast(o ? 'Disconnector open: a visible air gap. Now it is safe to earth and work.' : 'Disconnector closed'); },
    trip(id = 'cb400', reclose = true) { breaker(id, false); S.toast('Trip: contacts part in about 40 ms, the arc dies at the next current zero'); if (reclose) after(2.5, () => { breaker(id, true); S.toast('Reclosed'); }); },
    measure() { S.dataOn = true; dataLines.visible = true; for (let i = 0; i < 6; i++) after(i * .25, () => send('k400', TEAL, 26)); S.toast('543 A on each phase of line B → 1 A in the CT secondary → relays, meter, RTU, PMU'); },
    faultC() {
      const out = P('lineCfar', 1), hit = new THREE.Vector3(); at(out, out.len * .2, hit);
      flash(hit, 0xffffff, 4, .25); ring(V(hit.x, 0, hit.z), 0xff6a3a, 10, .8); S.toast('0 ms · phase-to-earth fault on line C');
      after(.6, () => { flash(RTU, 0xff3b2a, 1, .3); S.toast('20 ms · distance relay sees it in zone 1'); });
      after(1.3, () => { breaker('lineC', false); S.toast('60 ms · line C breakers open at both ends. Line B now carries all 345 MW'); });
      after(4.2, () => { breaker('lineC', true); S.toast('1 s later · auto-reclose: the fault was temporary, line C is back'); });
    },
  };

  const xr = new THREE.Group(); xr.visible = false; scene.add(xr);
  {
    const x = L.bank.xs[0], z = L.bank.zc, core = new THREE.MeshStandardMaterial({ color: 0x5c6470, roughness: .5, metalness: .4 }), cu = new THREE.MeshStandardMaterial({ color: 0xb8733a, roughness: .35, metalness: .7 });
    const add = (g, m, px, py, pz) => { const o = new THREE.Mesh(g, m); o.position.set(px, py, pz); xr.add(o); };
    for (const dz of [-1.6, 1.6]) { add(new THREE.CylinderGeometry(.55, .55, 3.2, 16), core, x, 2.3, z + dz); add(new THREE.CylinderGeometry(1.25, 1.25, 2.6, 20, 1, true), cu, x, 2.3, z + dz); add(new THREE.CylinderGeometry(.95, .95, 2.6, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xd08c4a, roughness: .4, metalness: .6, side: THREE.DoubleSide }), x, 2.3, z + dz); }
    add(new THREE.BoxGeometry(1.2, .55, 4.4), core, x, .95, z); add(new THREE.BoxGeometry(1.2, .55, 4.4), core, x, 3.65, z);
    label('xr:common', 'Common winding (330 kV)', x, 4.8, z - 1.6, 'xray'); label('xr:series', 'Series winding (adds up to 400 kV)', x, 4.8, z + 1.6, 'xray');
  }
  demo.xray = on => { xr.visible = on; const m = world.I.mats.tank; m.transparent = on; m.opacity = on ? .18 : 1; m.depthWrite = !on; m.needsUpdate = true; S.xray = on; S.onChange(); };

  // ---------- the attack, with and without GridGuard ----------
  function ggChecks(level4) {
    const fail = !level4;
    return [
      { n: 'Energy balance at Chișinău', d: fail ? 'Out 345 MW, in only −24 MW with line B at 0: 369 MW unaccounted' : 'In and out match: the attacker made them match', ok: !fail },
      { n: 'State estimate + χ²', d: fail ? 'Readings do not fit together' : 'Coherent false data passes the classic test', ok: !fail },
      { n: 'Largest residual', d: fail ? 'Line B RTU reading flagged and removed' : 'Nothing stands out', ok: !fail },
      { n: 'Redundancy', d: fail ? 'PMU 368 MW · far end 371 MW · RTU 0 MW' : 'PMU and far end also show 0 MW: attacker owns them', ok: !fail },
      { n: 'History', d: fail ? '350–375 MW all hour, then 0 with no switching event' : 'Values ramped down slowly', ok: !fail },
      { n: 'Switching authorization', d: fail ? 'Open line B? Independent channels say no → denied' : 'All channels agree the line is dead → allowed', ok: !fail, final: true },
    ];
  }
  const attack = {
    reset() {
      S.tamper = false; S.level4 = false; S.checks = null; S.attackStep = 0; S.overT = 0; S.src.B = S.src.C = true;
      S.meters.geometry.setDrawRange(0, 0); for (const id in dsAng) disconnector(id, false); for (const id of ['cb400', 'lineC', 'lineD', 'lineE']) breaker(id, true);
      S.cityLights.visible = true; glowC.visible = false; S.log = []; solve();
    },
    step(n) {
      S.attackStep = n; const M = S.meters.geometry, N = S.meterCount;
      if (n === 1) { M.setDrawRange(0, 1); flash(meterPos(0), 0xff3b2a, 6, .6); }
      if (n === 2) { M.setDrawRange(0, 1); ring(meterPos(0), 0xff3b2a, 30, 1.2); }
      if (n === 3) grow(Math.round(N * .35));
      if (n === 4) grow(N);
      if (n === 5) { S.tamper = true; S.dataOn = true; dataLines.visible = true; for (let i = 0; i < 6; i++) after(i * .2, () => send('k400', RED, 28)); solve(); }
      if (n === 6) {
        S.toast('Dispatcher: "Line B reads 0 MW. Open it and reroute."');
        send('cmd', YEL, routes.cmd.len / 3.2, () => {
          if (S.gg) { S.checks = ggChecks(S.level4).map(c => ({ ...c, shown: false })); S.checks.forEach((c, i) => after(.35 * (i + 1), () => { c.shown = true; S.onChange(); }));
            after(.35 * 7, () => { if (S.level4) { breaker('cb400', false, 'GridGuard allowed: all channels agreed'); S.toast('Every channel agreed, so GridGuard allowed it. Level 4 is the residual risk.'); } else { const p = poles('cb400')[1]; flash(V(p.x + .8, 2.4, p.z), 0xff3b2a, 2.2, .8); ring(V(p.x, 0, p.z), 0x3cff8a, 12, 1.2); S.toast('Blocked at the breaker. Alarm: false data suspected on line B RTU.'); } S.onChange(); });
          } else { breaker('cb400', false, 'Opened on false data'); S.toast('Breaker opens. 369 MW must find another path.'); }
        });
      }
      if (n === 7) { if (!S.cb.cb400) { glowC.visible = true; S.toast('Line C now carries 263 MW: 125% of its 210 MW limit'); } else S.toast('Line B stays in service. No cascade.'); }
      S.onChange();
    },
  };
  const meterPos = i => { const a = S.meters.geometry.attributes.position; return V(a.getX(i), a.getY(i), a.getZ(i)); };
  function grow(to) { const M = S.meters.geometry; const from = M.drawRange.count; fx.push({ t: 0, dur: 1.6, up: k => M.setDrawRange(0, Math.round(from + (to - from) * k)), end: () => {} }); }

  // ---------- frame ----------
  let tt = 0;
  function update(dt) {
    tt += dt;
    // line C thermal overload: protection trips it after a few (sped-up) seconds
    if (S.cb.lineC && S.F.C > RATING.C * 1.1) { S.overT += dt; glowC.visible = true; glowC.material.opacity = .35 + .35 * Math.sin(tt * 8); if (S.overT > 5) { breaker('lineC', false, 'Line C tripped on overload'); glowC.visible = false; S.toast('Overload protection trips line C. The cascade sheds 358 MW: Chișinău keeps 32% of its supply, from CET-2.'); } } else { S.overT = 0; if (glowC.visible && !(S.F.C > RATING.C)) glowC.visible = false; }
    glowB.visible = false;
    S.cityLights.visible = S.F.T > 0;
    // ~4 s to cross the city; going dark, the lights flicker ahead of the front
    WAVE.uTime.value += dt; const W = WAVE, sp = dt * 90;
    if (!S.cityLights.visible && W.uLo.value > DARK_STOP) { W.uLo.value = Math.max(DARK_STOP, W.uLo.value - sp); W.uFlick.value = 1; } else W.uFlick.value = 0;
    if (S.cityLights.visible && W.uHi.value < 1e4) { W.uHi.value -= sp; if (W.uHi.value < W.uLo.value - 60) W.uLo.value = W.uHi.value = 1e4; }
    vm.rotation && (vm.rotation.y = 0);
    updateParticles(dt); updatePackets(dt); updateFx(dt); updateDs(dt);
  }
  function setGG(on) { S.gg = on; groups.gg.visible = on; S.onChange(); }
  function setLayer(k, on) {
    if (k === 'flow') S.flowsOn = on;
    if (k === 'data') { S.dataOn = on; dataLines.visible = on; }
    if (k === 'vuln') { S.vulnOn = on; groups.vuln.visible = on; }
    if (k === 'earth') { S.earthOn = on; groups.earth.visible = on; }
    if (k === 'cut') { S.cut = on; groups.interior.visible = on; const roof = world.I.meshes['box|roof']; if (roof) roof.visible = !on; }
    S.onChange();
  }
  solve();
  return { S, update, demo, attack, breaker, disconnector, setGG, setLayer, groups, glowB, RATING, LOAD, flash };
}
