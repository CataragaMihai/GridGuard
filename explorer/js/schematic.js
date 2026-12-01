// Schematic view: the site seen from above as a green circuit board, with simple single-line symbols drawn
// where each part sits in the 3D model. One line per circuit (not three phases). Traces show live/dead from the sim.
import * as THREE from 'three';
import { L } from './world.js';

const X0 = -620, X1 = 300, Z0 = -300, Z1 = 260, Y = 90; // board extent (world metres), height above the tallest tower
const LIVE = { 400: '#f08a56', 330: '#f2c14e', 110: '#eadf9c', 10: '#c9d1d4' }, DEAD = '#3e6b48', WD = { 400: 3, 330: 2.4, 110: 1.8, 10: 1.1 };
const BG = '#0f5631', INK = '#eef2e4', DATA = '#5fd8e8', FONT = 'ui-monospace, Menlo, "JetBrains Mono", monospace';

export function createSchematic(scene, S, mobile) {
  const W = mobile ? 2048 : 4096, k = W / (X1 - X0), H = Math.round((Z1 - Z0) * k);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'); g.lineJoin = g.lineCap = 'round';
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const P = (x, z) => [(x - X0) * k, (z - Z0) * k];

  // ---------- drawing helpers (all sizes in metres) ----------
  const path = pts => { g.beginPath(); pts.forEach(([x, z], i) => { const [a, b] = P(x, z); i ? g.lineTo(a, b) : g.moveTo(a, b); }); };
  const line = (pts, w, col, dash) => { path(pts); g.lineWidth = w * k; g.strokeStyle = col; g.setLineDash(dash ? dash.map(d => d * k) : []); g.stroke(); g.setLineDash([]); };
  const trace = (pts, kv, live) => { line(pts, WD[kv] + 1.4, '#093a1f'); line(pts, WD[kv], live ? LIVE[kv] : DEAD); };
  const col = (kv, live) => live ? LIVE[kv] : DEAD;
  const disc = (x, z, r, c) => { const [a, b] = P(x, z); g.beginPath(); g.arc(a, b, r * k, 0, 7); g.fillStyle = c; g.fill(); };
  const via = (x, z, r = 1.3) => { disc(x, z, r, '#d9b45c'); disc(x, z, r * .45, '#0a2a17'); };
  // text is drawn 1.3x the given size so it reads at the opening zoom
  const txt = (s, x, z, m, align = 'left', c = INK, w = 600) => { const [a, b] = P(x, z); g.font = `${w} ${m * 1.3 * k}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, a, b); };
  const rect = (x, z, w, d, fill, stroke, lw = .5) => { const [a, b] = P(x - w / 2, z - d / 2); if (fill) { g.fillStyle = fill; g.fillRect(a, b, w * k, d * k); } if (stroke) { g.lineWidth = lw * k; g.strokeStyle = stroke; g.strokeRect(a, b, w * k, d * k); } };
  // breaker: square; filled = closed, hollow = open
  const brk = (x, z, closed, kv, live) => { rect(x, z, 6, 6, BG); if (closed) rect(x, z, 6, 6, col(kv, live), INK, .35); else { rect(x, z, 6, 6, null, col(kv, live), .9); rect(x, z, 7.2, 7.2, null, INK, .3); } };
  // disconnector: a gap with a hinged blade and a bar at the fixed contact. dir 'z' (vertical trace) or 'x'
  const dsw = (x, z, kv, live, dir = 'z') => {
    const v = dir === 'z', a = v ? [x, z - 3] : [x - 3, z], b = v ? [x, z + 3] : [x + 3, z];
    rect(x, z, v ? WD[kv] + 2 : 6.4, v ? 6.4 : WD[kv] + 2, BG);
    const c = col(kv, live); line([a, v ? [x + .8, z + 2.6] : [x + 2.6, z - .8]], .7, c);
    line(v ? [[x - 1.6, z + 3], [x + 1.6, z + 3]] : [[x + 3, z - 1.6], [x + 3, z + 1.6]], .7, c); disc(a[0], a[1], .7, c);
  };
  // transformer: two overlapping windings; (dx, dz) points from side A to side B
  const xf = (x, z, dx, dz, kvA, kvB, liveA, liveB, r = 4) => {
    for (const [s, kv, lv] of [[-1, kvA, liveA], [1, kvB, liveB]]) disc(x + s * dx * r * .55, z + s * dz * r * .55, r, BG);
    for (const [s, kv, lv] of [[-1, kvA, liveA], [1, kvB, liveB]]) { const [a, b] = P(x + s * dx * r * .55, z + s * dz * r * .55); g.beginPath(); g.arc(a, b, r * k, 0, 7); g.lineWidth = .8 * k; g.strokeStyle = col(kv, lv); g.stroke(); }
  };
  // pylon: silkscreen square with a cross
  const tower = (x, z) => { rect(x, z, 7, 7, BG, INK, .45); line([[x - 3.5, z - 3.5], [x + 3.5, z + 3.5]], .4, INK); line([[x + 3.5, z - 3.5], [x - 3.5, z + 3.5]], .4, INK); };

  function draw() {
    const bus = S.live, srcB = S.src.B, srcC = S.src.C, cb = S.cb;
    // board: solder-mask green, faint 10 m grid, edge, mounting holes
    g.fillStyle = BG; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(0,0,0,.05)'; for (let i = 0; i < W * H / 900; i++) g.fillRect(Math.random() * W, Math.random() * H, 2, 2);
    g.strokeStyle = 'rgba(0,0,0,.14)'; g.lineWidth = 1;
    for (let x = Math.ceil(X0 / 10) * 10; x <= X1; x += 10) { const [a] = P(x, 0); g.beginPath(); g.moveTo(a, 0); g.lineTo(a, H); g.stroke(); }
    for (let z = Math.ceil(Z0 / 10) * 10; z <= Z1; z += 10) { const [, b] = P(0, z); g.beginPath(); g.moveTo(0, b); g.lineTo(W, b); g.stroke(); }
    g.strokeStyle = INK; g.lineWidth = .6 * k; g.strokeRect(2 * k, 2 * k, W - 4 * k, H - 4 * k);
    for (const [x, z] of [[X0 + 9, Z0 + 9], [X1 - 9, Z0 + 9], [X0 + 9, Z1 - 9], [X1 - 9, Z1 - 9]]) { via(x, z, 5); }

    // silkscreen context: fence, road, local 10 kV line
    { const F = L.fence; line([[F.x0, F.z0], [F.x1, F.z0], [F.x1, F.z1], [F.x0, F.z1], [F.x0, F.z0]], .45, INK, [3, 2.4]); txt('STATION FENCE', F.x0 + 2, F.z1 + 4, 2.6); }
    for (const s of [-3.75, 3.75]) line([[L.road.x + s + .1 * Z0, Z0], [L.road.x + s + .1 * Z1, Z1]], .35, 'rgba(238,242,228,.6)');
    txt('ROAD L458', L.road.x + .1 * 240 + 6, 240, 3, 'left', 'rgba(238,242,228,.8)');
    line([[-159 + .1 * Z0, Z0], [-159 + .1 * Z1, Z1]], WD[10], 'rgba(201,209,212,.55)', [4, 3]);
    txt('10 kV local line · not fed from here', -159 + .1 * -270 - 3, -270, 2.6, 'right', 'rgba(238,242,228,.75)', 500);

    // control: cable trenches to the control building (copper and fibre), kiosks as pads
    for (const t of L.trenches) line(t, .6, DATA, [1.6, 1.2]);
    for (const id in L.kiosks) { const [x, z] = L.kiosks[id]; rect(x, z, 2.4, 2.4, DATA); }
    { const b = L.building, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, w = b.x1 - b.x0, d = b.z1 - b.z0;
      for (let x = b.x0 + 2; x <= b.x1 - 2; x += 2.5) for (const z of [b.z0 - .9, b.z1 + .9]) rect(x, z, 1.1, 1.8, '#d9b45c');
      rect(cx, cz, w, d, '#16191b', '#3a3f43', .4); disc(b.x0 + 2, b.z0 + 2, .7, '#3a3f43');
      txt('CONTROL BUILDING', cx, cz - 2, 2.5, 'center'); txt('SCADA · RTU · relays', cx, cz + 2.4, 2, 'center', '#aab3b8', 500); }

    // ---------- 400 kV: line B into the transformer bank ----------
    const B = L.b400, xB = B.ph[1];
    trace([[L.tB.x + .069 * (Z1 - L.tB.z), Z1], [L.tB.x, L.tB.z], [xB, B.zG], [xB, B.zCB]], 400, srcB);
    trace([[xB, B.zCB], [xB, 27]], 400, bus); // the bank side is fed from the 330 kV bus even with the breaker open
    tower(L.tB.x, L.tB.z); dsw(xB, B.zDS, 400, srcB); brk(xB, B.zCB, cb.cb400, 400, srcB);
    txt('LINE B · 400 kV', xB + 8, 190, 4.2); txt('from Vulcănești, 157 km', xB + 8, 196, 3, 'left', INK, 500);
    txt('400 kV bay', xB + 6, 64, 2.6, 'left', INK, 500);

    // bank: four single-phase units; 400 kV tie south, 330 kV tie north
    const xs = L.bank.xs, zc = L.bank.zc;
    trace([[xs[0], 27], [xB, 27]], 400, bus); trace([[xs[0], 9], [xs[2], 9]], 330, bus); via(xB, 27);
    // the east unit is the spare, as in the 3D model
    xs.forEach((x, i) => { const used = i < 3; if (used) { trace([[x, 27], [x, 24]], 400, bus); trace([[x, 12], [x, 9]], 330, bus); }
      xf(x, zc, 0, -1, 400, 330, used && bus, used && bus, 3.6); });
    txt('spare', xs[3], zc + 7.5, 2.2, 'center', INK, 500);
    txt('AUTOTRANSFORMERS', 91, zc - 2.4, 2.8); txt('400/330 kV · 3 + spare', 91, zc + 2.8, 2.2, 'left', INK, 500);

    // ---------- 330 kV double busbar ----------
    const zb1 = L.bus.z1[1], zb2 = L.bus.z2[1];
    for (const z of [zb1, zb2]) { line([[L.bus.x0, z], [L.bus.x1, z]], 4.6, '#093a1f'); line([[L.bus.x0, z], [L.bus.x1, z]], 3.4, col(330, bus)); }
    trace([[48, 9], [48, zb2]], 330, bus); brk(48, L.at330.zCB, true, 330, bus); via(48, zb1); via(48, zb2);
    txt('330 kV BUSBAR 1', L.bus.x1 + 4, zb1, 2.6); txt('330 kV BUSBAR 2', L.bus.x1 + 4, zb2, 2.6);
    trace([[L.coupler.xc, zb1], [L.coupler.xc, zb2]], 330, bus); brk(L.coupler.xc, (zb1 + zb2) / 2, true, 330, bus); txt('coupler', L.coupler.xc + 4.5, (zb1 + zb2) / 2, 2.2, 'left', INK, 500);
    // outgoing 330 kV lines to the north
    const N = L.north, names = { lineC: ['LINE C · 330 kV', 'to CERS Moldovenească'], lineD: ['LINE D · 330 kV', 'to Strășeni, circuit 1'], lineE: ['LINE E · 330 kV', 'to Strășeni, circuit 2'] };
    for (const ln of L.lines330) {
      const x = ln.xc, out = ln.id === 'lineC' ? srcC : bus && cb[ln.id];
      const dx = ln.far.x - x, dz = ln.far.z - N.zT, t = Math.min(1, (Z0 + 14 - N.zT) / dz, dx > 0 ? (X1 - 14 - x) / dx : 1), ex = x + dx * t, ez = N.zT + dz * t;
      trace([[x, zb1], [x, N.zCB]], 330, bus); trace([[x, N.zCB], [x, N.zT], [ex, ez]], 330, out);
      via(x, zb1); via(x, zb2); brk(x, N.zCB, cb[ln.id], 330, bus); dsw(x, N.zDS, 330, out); tower(x, N.zT);
      const [t1, t2] = names[ln.id], al = dx > 60 ? 'right' : 'left', lx = ex + (al === 'right' ? -4 : 5);
      txt(t1, lx, ez + 6, 3.6, al); txt(t2, lx, ez + 11, 2.8, al, INK, 500);
    }

    // ---------- 330/110 kV transformer and the 110 kV yard ----------
    const E = L.b110, xb = E.busX[1], xt = L.tr.xc;
    trace([[xt, zb2], [xt, L.tr.zc - 4]], 330, bus); via(xt, zb1); via(xt, zb2); brk(xt, L.tr.zCB, true, 330, bus);
    trace([[xt, L.tr.zc + 4], [xt, 30], [xb, 30]], 110, bus); xf(xt, L.tr.zc, 0, 1, 330, 110, bus, bus, 3.6);
    txt('330/110 kV', xt + 6, L.tr.zc - 1.5, 2.8); txt('transformer', xt + 6, L.tr.zc + 2.3, 2.4, 'left', INK, 500);
    line([[xb, 2], [xb, 70]], 3.6, '#093a1f'); line([[xb, 2], [xb, 70]], 2.6, col(110, bus)); via(xb, 30);
    txt('110 kV BUSBAR', xb, 75, 2.6, 'center');
    // feeders: bay, two towers, city substation gantry and transformer
    const tzs = [];
    E.feeders.forEach(zc => {
      const tz = zc + (zc - 42) * .15; tzs.push(tz);
      trace([[xb, zc], [E.xG, zc], [-176, tz], [-245, tz], [-300, tz], [-306, tz]], 110, bus); via(xb, zc);
      brk(E.xCB, zc, true, 110, bus); dsw(E.xDS, zc, 110, bus, 'x'); tower(-176, tz); tower(-245, tz);
      trace([[-314, tz], [-328.5, tz]], 10, bus); xf(-310, tz, -1, 0, 110, 10, bus, bus, 3.2); via(-328.5, tz, 1);
    });
    txt('110 kV FEEDERS', -150, tzs[0] - 6, 3); txt('to the city', -150, tzs[0] - 2, 2.4, 'left', INK, 500);
    txt('CITY SUBSTATION', -306, tzs[0] - 10, 3, 'center'); txt('110/10 kV', -306, tzs[0] - 6, 2.4, 'center', INK, 500);

    // ---------- the mock city: 10 kV cables along the streets, buildings as pads ----------
    const SX = [-571.5, -490.5, -409.5, -328.5], SZ = [-232.5, -142.5, -52.5, 37.5, 127.5, 217.5];
    for (const x of SX) trace([[x, SZ[0]], [x, SZ[5]]], 10, bus);
    for (const z of SZ) trace([[SX[0], z], [SX[3], z]], 10, bus);
    for (const x of SX) for (const z of SZ) via(x, z, 1);
    for (const [x, z, w, , d] of S.cityBlocks || []) { rect(x, z, w, d, bus ? '#b8933f' : '#284b33', INK, .35); rect(x, z, w - 3, d - 3, bus ? 'rgba(255,226,150,.35)' : null); }
    txt('CHIȘINĂU · MOCK CITY', -450, -268, 7, 'center'); txt('consumers fed through the city substation (schematic)', -450, -259, 3.2, 'center', INK, 500);

    // title block
    rect(228, 236, 136, 40, 'rgba(0,0,0,.12)', INK, .4);
    txt('SUBSTATION CHIȘINĂU 400/330 kV', 164, 224, 3.6); txt('Simplified single-line schematic, top view', 164, 231, 2.6, 'left', INK, 500);
    txt('Parts sit where they are in the 3D model.', 164, 238, 2.4, 'left', INK, 500); txt('Layout and bay counts are assumed.', 164, 244, 2.4, 'left', INK, 500);
    txt(bus ? 'STATE: energised' : 'STATE: BLACKOUT', 164, 251, 2.8, 'left', bus ? '#9ff0b0' : '#ff8a7a');
    tex.needsUpdate = true;
  }

  // ---------- "Oversimplify": the same site as a calm grey flowchart (nodes, green power lines, dashed control lines) ----------
  // Laid out loosely by geography (city left, line B bottom right, lines north) so switching modes keeps your bearings.
  const cv2 = document.createElement('canvas'); cv2.width = W; cv2.height = H;
  const q = cv2.getContext('2d'); q.lineJoin = 'round'; q.lineCap = 'round';
  const tex2 = new THREE.CanvasTexture(cv2); tex2.colorSpace = THREE.SRGBColorSpace; tex2.anisotropy = 8;
  const u = H / 100, SANS = '"Geologica", system-ui, sans-serif';
  const C2 = { bg: '#e9ecef', card: '#fbfbf9', ink: '#141920', mute: '#5b6470', line: '#cfd5dc', on: '#2e9d63', off: '#b3bac2', warn: '#c0392b' };
  // node: [id, comp, cx, cy, w, h (board fractions), shape, title, subtitle]. One chain, every arrow straight or one elbow, nothing crosses.
  const NODES = [
    ['city', 'city', .18, .52, .28, .76, 'big', 'Consumers', 'Chișinău, mock city'],
    ['citysub', 'citysub', .62, .85, .17, .13, 'box', 'City substation', '110 kV → 10 kV'],
    ['tr', 'tr', .62, .59, .17, .13, 'box', 'Transformer', '330 kV → 110 kV'],
    ['bus', 'bus', .62, .33, .32, .09, 'bar', '330 kV busbars', ''],
    ['bank', 'bank', .88, .59, .17, .13, 'box', 'Autotransformers', '400 kV → 330 kV'],
    ['lineB', 'towerB', .88, .85, .17, .11, 'pill', 'Line B', '400 kV from Vulcănești'],
    ['lineC', 'lineC', .72, .1, .17, .11, 'pill', 'Line C', 'link to MGRES'],
    ['lineDE', 'lineD', .52, .1, .17, .11, 'pill', 'Lines D and E', 'on to Strășeni'],
    ['ctrl', 'building', .40, .59, .13, .13, 'hex', 'Control', 'watches and switches'],
  ];
  const N2 = Object.fromEntries(NODES.map(n => [n[0], n]));
  const X = f => f * W, Yy = f => f * H;
  // point on a node's edge: side t/b/l/r, at offset o (fraction of board) along that edge from its centre
  const A = (id, side, o = 0) => { const [, , cx, cy, w, h] = N2[id]; return side === 't' ? [cx + o, cy - h / 2] : side === 'b' ? [cx + o, cy + h / 2] : side === 'l' ? [cx - w / 2, cy + o] : [cx + w / 2, cy + o]; };
  const rr = (x, y, w, h, r) => { q.beginPath(); q.moveTo(x + r, y); q.arcTo(x + w, y, x + w, y + h, r); q.arcTo(x + w, y + h, x, y + h, r); q.arcTo(x, y + h, x, y, r); q.arcTo(x, y, x + w, y, r); q.closePath(); };
  const fit = (s, maxW, size, w = 600) => { let z = size; do { q.font = `${w} ${z}px ${SANS}`; } while (q.measureText(s).width > maxW && (z -= 2) > 10); return z; };
  const wrap = (s, maxW) => { const out = []; let cur = ''; for (const wd of s.split(' ')) { const t = cur ? cur + ' ' + wd : wd; if (q.measureText(t).width > maxW && cur) { out.push(cur); cur = wd; } else cur = t; } if (cur) out.push(cur); return out; };
  const arrow = (pts, live, dashed) => {
    const P2 = pts.map(([fx, fy]) => [X(fx), Yy(fy)]); q.beginPath(); P2.forEach(([x, y], i) => i ? q.lineTo(x, y) : q.moveTo(x, y));
    q.lineWidth = dashed ? .28 * u : .55 * u; q.strokeStyle = dashed ? C2.mute : live ? C2.on : C2.off; q.setLineDash(dashed ? [1 * u, .8 * u] : live ? [] : [1.4 * u, 1 * u]); q.stroke(); q.setLineDash([]);
    if (dashed) return; const [x1, y1] = P2[P2.length - 1], [x0, y0] = P2[P2.length - 2], a = Math.atan2(y1 - y0, x1 - x0), s = 1.5 * u;
    q.beginPath(); q.moveTo(x1, y1); q.lineTo(x1 - s * Math.cos(a - .45), y1 - s * Math.sin(a - .45)); q.lineTo(x1 - s * Math.cos(a + .45), y1 - s * Math.sin(a + .45)); q.closePath(); q.fillStyle = live ? C2.on : C2.off; q.fill();
  };
  const node = (id, live, badge) => {
    const [, , cx, cy, fw, fh, shape, title, sub] = N2[id], w = X(fw), h = Yy(fh), x = X(cx) - w / 2, y = Yy(cy) - h / 2;
    q.save(); q.shadowColor = 'rgba(20,25,32,.12)'; q.shadowBlur = .9 * u; q.shadowOffsetY = .25 * u; q.fillStyle = C2.card;
    if (shape === 'hex') { const k2 = h / 2; q.beginPath(); q.moveTo(x + k2 * .6, y); q.lineTo(x + w - k2 * .6, y); q.lineTo(x + w, y + k2); q.lineTo(x + w - k2 * .6, y + h); q.lineTo(x + k2 * .6, y + h); q.lineTo(x, y + k2); q.closePath(); }
    else rr(x, y, w, h, shape === 'pill' ? h / 2 : shape === 'bar' ? .5 * u : shape === 'big' ? 1.6 * u : 1 * u);
    q.fill(); q.restore(); q.lineWidth = .3 * u; q.strokeStyle = shape === 'hex' ? C2.mute : live ? C2.on : C2.line; q.stroke();
    q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = C2.ink;
    if (shape === 'big') {
      q.font = `600 ${5 * u}px ${SANS}`; q.fillText(title, X(cx), y + 5.5 * u); q.font = `400 ${2.2 * u}px ${SANS}`; q.fillStyle = C2.mute; wrap(sub, w - 3 * u).slice(0, 2).forEach((ln, i) => q.fillText(ln, X(cx), y + 9.6 * u + i * 2.6 * u));
      // the buildings: lit when powered
      const cols = 5, rows = 7, gw = w - 6 * u, gh = h - 26 * u, bw = gw / cols, bh = gh / rows;
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { q.fillStyle = live ? ((i * 7 + j * 3) % 5 ? '#f3d38b' : '#e9dcc0') : '#cfd3d8'; rr(x + 3 * u + i * bw + .5 * u, y + 16 * u + j * bh + .5 * u, bw - u, bh - u, .4 * u); q.fill(); }
      q.font = `600 ${2.6 * u}px ${SANS}`; q.fillStyle = live ? C2.on : C2.warn; q.fillText(live ? '● Powered' : '● Blackout: 68% without power', X(cx), y + h - 5 * u);
      return;
    }
    const ty = sub ? (shape === 'bar' ? y + h * .38 : Yy(cy) - 1.5 * u) : Yy(cy);
    fit(title, w - 2.4 * u, 2.9 * u); q.fillText(title, X(cx), ty);
    if (sub && shape !== 'bar') { q.font = `400 ${2.05 * u}px ${SANS}`; q.fillStyle = C2.mute; wrap(sub, w - 2.4 * u).slice(0, 2).forEach((ln, i) => q.fillText(ln, X(cx), Yy(cy) + 1.6 * u + i * 2.4 * u)); }
    if (badge) { q.font = `700 ${1.9 * u}px ${SANS}`; const bw = q.measureText(badge).width + 1.6 * u; q.fillStyle = C2.warn; rr(x + w - bw * .8, y - 1.3 * u, bw, 2.6 * u, 1.3 * u); q.fill(); q.fillStyle = '#fff'; q.fillText(badge, x + w - bw * .8 + bw / 2, y); }
  };
  function drawSimple() {
    const bus = S.live, cb = S.cb, B = S.src.B && cb.cb400, Cin = S.src.C && cb.lineC;
    q.fillStyle = C2.bg; q.fillRect(0, 0, W, H);
    q.fillStyle = 'rgba(20,25,32,.05)'; for (let x = 2 * u; x < W; x += 3 * u) for (let y = 2 * u; y < H; y += 3 * u) q.fillRect(x, y, .22 * u, .22 * u);
    // power lines (arrows show the direction power flows)
    const DE = bus && (cb.lineD || cb.lineE), up = (id, o) => A(id, 't', o), dn = (id, o) => A(id, 'b', o);
    arrow([up('lineB'), dn('bank')], B);
    arrow([up('bank'), [N2.bank[2], N2.bus[3]], A('bus', 'r')], B && bus);
    arrow([dn('lineC'), up('bus', N2.lineC[2] - N2.bus[2])], Cin);
    arrow([up('bus', N2.lineDE[2] - N2.bus[2]), dn('lineDE')], DE);
    arrow([dn('bus'), up('tr')], bus);
    arrow([dn('tr'), up('citysub')], bus);
    arrow([A('citysub', 'l'), A('city', 'r', N2.citysub[3] - N2.city[3])], bus);
    // control: two short dashed links from the control building
    arrow([up('ctrl'), [N2.ctrl[2], N2.bus[3]], A('bus', 'l')], true, true);
    arrow([A('ctrl', 'r'), A('tr', 'l')], true, true);
    for (const id of ['bank', 'bus', 'tr', 'citysub', 'ctrl']) node(id, id === 'ctrl' || bus);
    node('lineB', S.src.B, !cb.cb400 ? 'OPEN' : null); node('lineC', S.src.C, !cb.lineC ? 'OPEN' : null); node('lineDE', DE, !cb.lineD || !cb.lineE ? 'OPEN' : null);
    node('city', bus);
    q.textAlign = 'left'; q.textBaseline = 'middle'; q.font = `600 ${3.2 * u}px ${SANS}`; q.fillStyle = C2.ink; q.fillText('How the station connects', X(.04), Yy(.05));
    tex2.needsUpdate = true;
  }

  // ---------- board mesh: radial reveal from the board centre, and a radial wipe between the two drawings ----------
  const U = { map: { value: tex }, map2: { value: tex2 }, uR: { value: 0 }, uW: { value: 0 }, uC: { value: new THREE.Vector2((X0 + X1) / 2, (Z0 + Z1) / 2) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, fog: false, toneMapped: false,
    vertexShader: 'varying vec2 vUv; varying vec2 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D map, map2; uniform float uR, uW; uniform vec2 uC; varying vec2 vUv; varying vec2 vW;
      void main(){ float d = distance(vW, uC); if (d > uR) discard;
        vec4 c = mix(texture2D(map, vUv), texture2D(map2, vUv), step(d, uW));
        c.rgb = mix(c.rgb, vec3(.6, 1., .82), smoothstep(uR - 18., uR, d) * .8);
        if (uW > 0. && uW < 1100.) c.rgb = mix(c.rgb, vec3(.18, .62, .39), (1. - smoothstep(0., 10., abs(d - uW))) * .7);
        gl_FragColor = c;
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0).rotateX(-Math.PI / 2), mat);
  mesh.position.set((X0 + X1) / 2, Y, (Z0 + Z1) / 2); mesh.renderOrder = 20; mesh.visible = false; scene.add(mesh);

  let target = 0, delay = 0, dirty = true, dirty2 = true, simple = false;
  const RMAX = 1200;
  return {
    center: [(X0 + X1) / 2, (Z0 + Z1) / 2], size: [X1 - X0, Z1 - Z0], y: Y,
    get on() { return target > 0; },
    get simple() { return simple; },
    setSimple(on) { simple = on; if (on && dirty2) { drawSimple(); dirty2 = false; } },
    // board point (world x, z) -> component id of the flowchart node there (simple mode only)
    hit(x, z) { const fx = (x - X0) / (X1 - X0), fy = (z - Z0) / (Z1 - Z0); const n = NODES.find(([, , cx, cy, w, h]) => Math.abs(fx - cx) < w / 2 && Math.abs(fy - cy) < h / 2); return n && n[1]; },
    show(wait = 0) { if (dirty) { draw(); dirty = false; } if (simple && dirty2) { drawSimple(); dirty2 = false; } mesh.visible = true; target = RMAX; delay = wait; },
    hide() { target = 0; delay = 0; },
    redraw() { if (mesh.visible) { draw(); if (simple) drawSimple(); else dirty2 = true; } else dirty = dirty2 = true; },
    update(dt) {
      const w = U.uW.value, wt = simple ? RMAX : 0; if (w !== wt) U.uW.value = simple ? Math.min(RMAX, w + dt * 1000) : Math.max(0, w - dt * 1000);
      if (delay > 0) { delay -= dt; return; }
      const r = U.uR.value; if (r === target) return;
      U.uR.value = target > r ? Math.min(target, r + dt * 900) : Math.max(0, r - dt * 1800);
      if (U.uR.value === 0) mesh.visible = false;
    },
  };
}
