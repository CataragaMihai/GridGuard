// Procedural canvas textures. Stage 2 budget was 6 textures ≤ 512 px; the texture pass (30 Nov) went over it on purpose
// for the ground, weeds, road, slabs, trenches, facades, roof, control room and city (Mihai's call).
import * as THREE from 'three';

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function make(size, draw, rep = [1, 1], color = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 4;
  return t;
}
// any-size canvas texture (make() is square)
export function make2(w, h, draw, rep = [1, 1], color = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 8;
  return t;
}
const speck = (g, s, n, cols, r0, r1) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[(rnd() * cols.length) | 0]; const r = r0 + rnd() * (r1 - r0); g.beginPath(); g.ellipse(rnd() * s, rnd() * s, r, r * (.6 + rnd() * .5), rnd() * 3, 0, 6.3); g.fill(); } };

export function makeTextures(mobile) {
  const S = mobile ? 256 : 512;
  const T = {};
  // white limestone gravel inside the yard (your photos)
  T.gravel = make(S, (g, s) => { g.fillStyle = '#b8b3a7'; g.fillRect(0, 0, s, s); speck(g, s, s * 9, ['#9d988c', '#d6d1c4', '#c9c3b5', '#8a857a', '#e6e1d4', '#a9a497'], .6, s / 160); }, [60, 44]);
  // dry earth with grass litter outside (your photos): fine strokes, no round blotches; 12 m per tile.
  // The ground material also mixes a second, rotated sample and a slow brightness noise (see groundMaterial) so it doesn't tile visibly.
  const GS = mobile ? 512 : 1024;
  T.ground = make(GS, (g, s) => {
    g.fillStyle = '#6c5b47'; g.fillRect(0, 0, s, s);
    speck(g, s, 220, ['rgba(88,72,55,.22)', 'rgba(128,112,88,.18)', 'rgba(78,70,60,.22)', 'rgba(112,102,84,.18)'], s / 50, s / 14);
    speck(g, s, s * 9, ['#5e4f3d', '#7b6851', '#88765e', '#534536', '#94826a'], .4, 1.3);
    for (let i = 0; i < s * 12; i++) {
      const x = rnd() * s, y = rnd() * s, a = rnd() * 6.3, l = 2 + rnd() * s / 45;
      g.strokeStyle = ['#a8946f', '#8e7c5b', '#5a4937', '#7a705a', '#b8a883', '#4a3e30'][(rnd() * 6) | 0]; g.globalAlpha = .45 + rnd() * .45; g.lineWidth = .5 + rnd() * .9;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + .4) * l * .5, y + Math.sin(a + .4) * l * .5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    g.globalAlpha = 1; speck(g, s, s * .7, ['#b5aa97', '#9b9284', '#c4baa6'], .7, 1.8);
  }, [217, 217]);
  // a tuft of dry weeds on a transparent background: stems, side twigs and the dark seed heads seen in the videos
  T.weed = make(256, (g, s) => {
    g.clearRect(0, 0, s, s); g.lineCap = 'round';
    for (let i = 0; i < 60; i++) {
      const x0 = s * (.15 + rnd() * .7), h = s * (.35 + rnd() * .62), lean = (rnd() - .5) * s * .35, x1 = x0 + lean, y1 = s - h;
      g.strokeStyle = ['#9c8664', '#7f6b50', '#b59f78', '#6e5d48', '#8f8674', '#a89878'][(rnd() * 6) | 0]; g.lineWidth = 1.2 + rnd() * 2.2;
      g.beginPath(); g.moveTo(x0, s); g.quadraticCurveTo(x0 + lean * .2, s - h * .55, x1, y1); g.stroke();
      if (rnd() < .5) { const t = .4 + rnd() * .4, bx = x0 + lean * t * t, by = s - h * t, d = (rnd() < .5 ? -1 : 1) * s * (.05 + rnd() * .1); g.lineWidth *= .6; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + d, by - s * (.05 + rnd() * .1)); g.stroke(); }
      if (rnd() < .3) { g.fillStyle = rnd() < .6 ? '#4a3e32' : '#6a5a46'; g.beginPath(); g.ellipse(x1, y1, 3 + rnd() * 4, 3 + rnd() * 4, 0, 0, 6.3); g.fill(); }
    }
  });
  // precast fence panel: top band of three circles, a diamond with a circle, from the photos
  T.fence = make(S / 2, (g, s) => {
    g.fillStyle = '#c4c1b9'; g.fillRect(0, 0, s, s);
    speck(g, s, s * 3, ['#b5b2a9', '#cfccc4', '#aeaaa0'], .5, 1.5);
    const emb = (fn, w) => { g.lineWidth = w; g.strokeStyle = 'rgba(255,255,255,.55)'; g.save(); g.translate(-1.2, -1.2); fn(); g.stroke(); g.restore(); g.strokeStyle = 'rgba(60,58,52,.5)'; g.save(); g.translate(1.2, 1.2); fn(); g.stroke(); g.restore(); };
    const top = s * .3;
    for (let i = 0; i < 3; i++) { const cx = s * (i + .5) / 3; emb(() => { g.beginPath(); g.rect(cx - s / 6 + 3, 4, s / 3 - 6, top - 8); }, 2); emb(() => { g.beginPath(); g.arc(cx, top * .5, s * .06, 0, 6.3); }, 2); emb(() => { g.beginPath(); g.arc(cx, top * .5, s * .025, 0, 6.3); }, 1.5); }
    g.fillStyle = 'rgba(120,85,50,.25)'; for (let i = 0; i < 3; i++) g.fillRect(s * (i + .5) / 3 - s / 6 + 4, top - 10, s / 3 - 8, 6);
    emb(() => { g.beginPath(); g.moveTo(s * .08, s * .64); g.lineTo(s * .5, s * .38); g.lineTo(s * .92, s * .64); g.lineTo(s * .5, s * .9); g.closePath(); }, 2.5);
    emb(() => { g.beginPath(); g.arc(s * .5, s * .64, s * .07, 0, 6.3); }, 2); emb(() => { g.beginPath(); g.arc(s * .5, s * .64, s * .03, 0, 6.3); }, 1.5);
    emb(() => { g.beginPath(); g.moveTo(0, top); g.lineTo(s, top); }, 2);
    g.fillStyle = 'rgba(90,80,60,.18)'; for (let i = 0; i < 30; i++) g.fillRect(rnd() * s, top, 1 + rnd() * 2, rnd() * s * .5);
  });
  // plain concrete for walls, plinths and roads
  T.concrete = make(S / 2, (g, s) => { g.fillStyle = '#b9bab8'; g.fillRect(0, 0, s, s); speck(g, s, s * 6, ['#aeafad', '#c7c8c5', '#b2b3b0', '#c4c4c0'], .5, 2.2); g.fillStyle = 'rgba(80,75,65,.05)'; for (let i = 0; i < 12; i++) g.fillRect(rnd() * s, rnd() * s * .4, 1 + rnd() * 2, s * .15); }, [2, 2]);
  T.asphalt = make(S / 2, (g, s) => { g.fillStyle = '#3d3f42'; g.fillRect(0, 0, s, s); speck(g, s, s * 8, ['#34363a', '#4a4c50', '#2e3033', '#55575a'], .4, 1.3); }, [2, 200]);
  // road L458: one tile is 7.5 m across × 15 m along. Worn grey asphalt, wheel paths, cracks, patches,
  // solid edge lines and a dashed centre line (3 m dash, 12 m gap), as in your photo from the car.
  T.road = make2(256, 512, (g, w, h) => {
    const m = w / 7.5;
    g.fillStyle = '#585a5e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < w * h / 6; i++) { g.fillStyle = ['#45474b', '#5c5e62', '#3d3f43', '#686a6d'][(rnd() * 4) | 0]; g.fillRect(rnd() * w, rnd() * h, 1, 1); }
    for (const c of [1.875, 5.625]) for (const d of [-.9, .9]) { g.fillStyle = 'rgba(28,28,32,.16)'; g.fillRect((c + d - .3) * m, 0, .6 * m, h); }
    for (let i = 0; i < 3; i++) { const x = rnd() * w * .8, y = rnd() * h, pw = (1 + rnd() * 2) * m, ph = (1 + rnd() * 3) * m; g.fillStyle = 'rgba(40,41,44,.22)'; g.fillRect(x, y, pw, ph); g.strokeStyle = 'rgba(25,25,28,.25)'; g.lineWidth = 1; g.strokeRect(x, y, pw, ph); }
    g.strokeStyle = 'rgba(22,22,25,.7)'; for (let i = 0; i < 14; i++) { let x = rnd() * w, y = rnd() * h; g.lineWidth = .6 + rnd() * .8; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (rnd() - .5) * 18; y += (rnd() - .2) * 22; g.lineTo(x, y); } g.stroke(); }
    for (const x of [.35 * m, w - .35 * m]) for (let y = 0; y < h; y += 2) { g.fillStyle = `rgba(228,226,214,${.5 + rnd() * .25})`; g.fillRect(x - .075 * m, y, .15 * m, 2); }
    for (let y = 0; y < 3 * m; y += 2) if (rnd() < .9) { g.fillStyle = `rgba(232,230,220,${.6 + rnd() * .3})`; g.fillRect(w / 2 - .06 * m, y, .12 * m, 2); }
    for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(150,140,120,.35)'; const e = rnd() < .5 ? rnd() * 6 : w - rnd() * 6; g.fillRect(e, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
  });
  // precast concrete road plate, 2 m × 6 m (typical of Soviet-era yards); joints, chipped edges, stains
  T.slab = make2(128, 384, (g, w, h) => {
    g.fillStyle = '#aeada7'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < w * h / 5; i++) { g.fillStyle = ['#a4a39d', '#b8b7b1', '#9e9d97', '#c2c1bb'][(rnd() * 4) | 0]; g.fillRect(rnd() * w, rnd() * h, 1, 1); }
    for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '90,80,60' : '60,62,64'},.035)`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 10 + rnd() * 25, 8 + rnd() * 30, rnd() * 3, 0, 6.3); g.fill(); }
    g.strokeStyle = 'rgba(70,66,60,.35)'; g.lineWidth = .7; for (let i = 0; i < 2; i++) { let x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (rnd() - .5) * 16; y += (rnd() - .5) * 16; g.lineTo(x, y); } g.stroke(); }
    g.fillStyle = 'rgba(48,46,42,.75)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h);
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(2, 2, w - 2, 1); g.fillRect(2, 2, 1, h - 2);
  });
  // cable trench cover slab, 0.9 m × 0.5 m: joint lines and two lifting holes
  T.trench = make2(144, 80, (g, w, h) => {
    g.fillStyle = '#9d9c96'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < w * h / 4; i++) { g.fillStyle = ['#93928c', '#a8a7a1', '#8a8983', '#b2b1ab'][(rnd() * 4) | 0]; g.fillRect(rnd() * w, rnd() * h, 1, 1); }
    g.fillStyle = 'rgba(40,38,35,.8)'; g.fillRect(0, 0, w, 3); g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(0, 3, w, 1);
    for (const x of [w * .25, w * .75]) { g.fillStyle = '#3a3835'; g.fillRect(x - 5, h / 2 - 2, 10, 4); }
    g.fillStyle = 'rgba(70,60,45,.12)'; g.fillRect(0, h - 10, w, 10);
  });
  // flat roof, 2 m tile: grey mineral-granule bitumen membrane in 1 m rolls with lapped seams, weathered patches
  T.roof = make(512, (g, s) => {
    g.fillStyle = '#8b8a86'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < s * s / 3; i++) { g.fillStyle = ['#7f7e7a', '#96958f', '#73726e', '#a3a29b', '#868a8c'][(rnd() * 5) | 0]; g.fillRect(rnd() * s, rnd() * s, 1.3, 1.3); }
    for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '60,58,55' : '150,145,130'},${.06 + rnd() * .08})`; g.beginPath(); g.ellipse(rnd() * s, rnd() * s, 30 + rnd() * 90, 15 + rnd() * 50, rnd() * 3, 0, 6.3); g.fill(); }
    for (const y of [0, s / 2]) { g.fillStyle = 'rgba(40,40,42,.35)'; g.fillRect(0, y, s, 3); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, y + 3, s, 2); }
  });
  // weathered paint for tanks and cabinets: faint vertical streaks
  T.paint = make(S / 4, (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); speck(g, s, s * 2, ['rgba(120,125,130,.10)', 'rgba(255,255,255,.2)'], .5, 2); for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(${rnd() > .6 ? '120,90,60' : '100,105,110'},${.02 + rnd() * .04})`; g.fillRect(rnd() * s, rnd() * s * .5, 1 + rnd() * 2, s * (.2 + rnd() * .5)); } }, [1, 1]);
  T.groundS = T.ground.clone(); T.groundS.repeat.set(2, 2); T.gravelS = T.gravel.clone(); T.gravelS.repeat.set(3, 2);
  return T;
}

// Plastered facade of the control building, drawn to the wall's real size so the windows line up with the plan.
// wins: window centres in metres from the left edge (as seen from outside); door: centre or null.
export function facade(wM, hM, wins, door, mobile) {
  const ppm = mobile ? 40 : 64, W = Math.round(wM * ppm), H = Math.round(hM * ppm), Y = y => H - y * ppm;
  return make2(W, H, (g) => {
    g.fillStyle = '#d6d0c2'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H / 3; i++) { g.fillStyle = ['#cfc9bb', '#ddd7c9', '#c8c2b4', '#e2dccf'][(rnd() * 4) | 0]; g.fillRect(rnd() * W, rnd() * H, 1, 1); }
    for (let x = 6 * ppm; x < W; x += 6 * ppm) { g.fillStyle = 'rgba(90,85,75,.25)'; g.fillRect(x, 0, 2, H); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x + 2, 0, 1, H); }
    for (let i = 0; i < W / 9; i++) { const x = rnd() * W, l = (.3 + rnd() * 1.6) * ppm; const gr = g.createLinearGradient(0, 0, 0, l); gr.addColorStop(0, `rgba(95,88,74,${.08 + rnd() * .12})`); gr.addColorStop(1, 'rgba(95,88,74,0)'); g.fillStyle = gr; g.fillRect(x, 0, 1 + rnd() * 4, l); }
    g.fillStyle = '#958f83'; g.fillRect(0, Y(.6), W, .6 * ppm); g.fillStyle = 'rgba(0,0,0,.15)'; g.fillRect(0, Y(.6), W, 3);
    for (let i = 0; i < W / 3; i++) { g.fillStyle = 'rgba(60,55,48,.25)'; g.fillRect(rnd() * W, Y(.6) + rnd() * .6 * ppm, 2, 2); }
    for (const cx of wins) {
      const x0 = (cx - 1.1) * ppm, x1 = (cx + 1.1) * ppm, y0 = Y(2.9), y1 = Y(1.4), f = .07 * ppm;
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
      g.fillStyle = '#e9e8e3'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
      for (let k = 0; k < 3; k++) {
        const px0 = x0 + f + k * (x1 - x0 - f) / 3, px1 = x0 + (k + 1) * (x1 - x0 - f) / 3;
        const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, '#6c7b8d'); gr.addColorStop(.55, '#3a4552'); gr.addColorStop(1, '#2a323b'); g.fillStyle = gr; g.fillRect(px0, y0 + f, px1 - px0, y1 - y0 - 2 * f);
        g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.moveTo(px0, y0 + f + (y1 - y0) * .55); g.lineTo(px0 + (px1 - px0) * .5, y0 + f); g.lineTo(px0 + (px1 - px0) * .75, y0 + f); g.lineTo(px0, y1 - f); g.fill();
        if (rnd() < .35) { g.fillStyle = '#d9d6cc'; const bl = (y1 - y0 - 2 * f) * (.2 + rnd() * .5); g.fillRect(px0, y0 + f, px1 - px0, bl); g.fillStyle = 'rgba(0,0,0,.12)'; for (let yy = y0 + f; yy < y0 + f + bl; yy += 3) g.fillRect(px0, yy, px1 - px0, 1); }
      }
      g.fillStyle = '#b9b4a8'; g.fillRect(x0 - .06 * ppm, y1, x1 - x0 + .12 * ppm, .07 * ppm); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x0 - .06 * ppm, y1 + .07 * ppm, x1 - x0 + .12 * ppm, 2);
    }
    if (door != null) {
      const x0 = (door - .8) * ppm, x1 = (door + .8) * ppm, y0 = Y(2.4), y1 = Y(0);
      g.fillStyle = '#3e4246'; g.fillRect(x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 4);
      g.fillStyle = '#5d6267'; g.fillRect(x0, y0, (x1 - x0) / 2 - 1, y1 - y0); g.fillRect((x0 + x1) / 2 + 1, y0, (x1 - x0) / 2 - 1, y1 - y0);
      g.fillStyle = 'rgba(255,255,255,.08)'; for (let k = 0; k < 2; k++) g.fillRect(x0 + k * (x1 - x0) / 2 + 6, y0 + 6, (x1 - x0) / 2 - 14, (y1 - y0) * .4);
      g.fillStyle = '#b9bcbf'; g.fillRect((x0 + x1) / 2 - 8, Y(1.05), 5, 12);
      const sx = (door + 1.3) * ppm, sy = Y(2.1), sw = .3 * ppm; g.fillStyle = '#fff'; g.fillRect(sx, sy, sw, sw * 1.3); g.fillStyle = '#f2c400'; g.beginPath(); g.moveTo(sx + sw / 2, sy + 3); g.lineTo(sx + sw - 3, sy + sw * .8); g.lineTo(sx + 3, sy + sw * .8); g.fill(); g.fillStyle = '#111'; g.fillRect(sx + sw / 2 - 1, sy + sw * .3, 2, sw * .35);
      g.fillStyle = '#2d5fa0'; g.fillRect((door - .5) * ppm, Y(2.75), .9 * ppm, .22 * ppm);
    }
  });
}

// Soviet panel blocks for the city: a 12 m × 12 m tile of 4 floors × 4 windows, plus a matching map of lit windows
export function cityTextures() {
  // 24 m × 24 m tile: 8 floors × 8 windows of 3 m, so the pattern repeats less across the blocks
  const N = 8, lit = [];
  for (let i = 0; i < N * N; i++) lit.push(rnd() < .28 ? ['#ffd9a0', '#ffe9c4', '#fff1d8', '#ffc98a', '#cfe0ff'][(rnd() * 5) | 0] : null);
  const cell = (s, r, c) => [c * s / N + s / (N * 4), r * s / N + s / (N * 3.5), s / (N * 2)];
  const day = make(512, (g, s) => {
    g.fillStyle = '#b5b2a8'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < s * s / 4; i++) { g.fillStyle = ['#adaaa0', '#bcb9af', '#a5a298'][(rnd() * 3) | 0]; g.fillRect(rnd() * s, rnd() * s, 1, 1); }
    g.fillStyle = 'rgba(50,50,50,.3)'; for (let k = 0; k <= N; k++) { g.fillRect(0, k * s / N, s, 2); if (k % 2 === 0) g.fillRect(k * s / N, 0, 2, s); }
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const [x, y, w] = cell(s, r, c); g.fillStyle = '#d6d3ca'; g.fillRect(x - 2, y - 2, w + 4, w + 4); g.fillStyle = lit[r * N + c] ? '#4a4638' : '#30353b'; g.fillRect(x, y, w, w); if (c % 4 === 3) { g.fillStyle = '#76776f'; g.fillRect(x - 6, y + w + 2, w + 12, 6); } }
  });
  const glow = make(512, (g, s) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, s, s);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (lit[r * N + c]) { const [x, y, w] = cell(s, r, c); g.fillStyle = lit[r * N + c]; g.globalAlpha = .55 + rnd() * .45; g.fillRect(x, y, w, w); }
    g.globalAlpha = 1;
  });
  // lawn, 8 m tile: blade strokes in mixed greens, some yellowed and dark clumps, a few bare specks
  const grass = make(512, (g, s) => {
    g.fillStyle = '#5d7443'; g.fillRect(0, 0, s, s);
    speck(g, s, 260, ['rgba(70,95,48,.5)', 'rgba(120,135,70,.35)', 'rgba(52,72,38,.5)'], 8, 26);
    const C = ['#4d6638', '#6c8a4c', '#7f9858', '#56703e', '#90a061', '#a3a56a', '#3f5630'];
    g.lineWidth = 1.2; for (let i = 0; i < 26000; i++) { const x = rnd() * s, y = rnd() * s, l = 3 + rnd() * 6, a = -1.57 + (rnd() - .5) * 1.2; g.strokeStyle = C[(rnd() * C.length) | 0]; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    speck(g, s, 70, ['rgba(110,92,62,.55)', 'rgba(96,82,58,.45)'], 1.5, 4);
  });
  // 21 m street, one tile along: 2 m paved sidewalks + curbs, 4 lanes, double centre line, dashed lane lines (3 m on, 4 m off)
  const asphalt = (g, w, h) => { g.fillStyle = '#4b4d51'; g.fillRect(0, 0, w, h); for (let i = 0; i < w * h / 3; i++) { g.fillStyle = ['#45474b', '#525458', '#3f4144', '#57595c'][(rnd() * 4) | 0]; g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); } speck(g, Math.max(w, h), 14, ['rgba(30,30,32,.18)', 'rgba(90,90,92,.12)'], 10, 40); };
  const M = 512 / 21;
  const walk = (g, x0, y0, w, h) => { g.fillStyle = '#8f8c85'; g.fillRect(x0, y0, w, h); g.fillStyle = 'rgba(60,58,54,.35)'; for (let y = y0; y < y0 + h; y += M * .5) g.fillRect(x0, y, w, 1); for (let x = x0; x < x0 + w; x += M * .5) g.fillRect(x, y0, 1, h); };
  const street = make(512, (g, s) => {
    asphalt(g, s, s);
    walk(g, 0, 0, 2 * M, s); walk(g, 19 * M, 0, 2 * M, s);
    g.fillStyle = '#b9b6ad'; g.fillRect(2 * M - 3, 0, 5, s); g.fillRect(19 * M - 2, 0, 5, s);
    g.fillStyle = 'rgba(235,235,228,.9)';
    g.fillRect(10.5 * M - 6, 0, 4, s); g.fillRect(10.5 * M + 2, 0, 4, s);
    for (const lx of [6.25, 14.75]) for (let k = 0; k < 3; k++) g.fillRect(lx * M - 2, k * 7 * M, 4, 3 * M);
    for (const lx of [2.5, 18.5]) g.fillRect(lx * M - 2, 0, 3, s);
  });
  // junction, 21 x 21 m: sidewalk corners and a zebra crossing on each side
  const cross = make(512, (g, s) => {
    asphalt(g, s, s);
    for (const [x, y] of [[0, 0], [19, 0], [0, 19], [19, 19]]) walk(g, x * M, y * M, 2 * M, 2 * M);
    g.fillStyle = 'rgba(235,235,228,.9)';
    for (let q = 0; q < 4; q++) { g.save(); g.translate(s / 2, s / 2); g.rotate(q * Math.PI / 2); g.translate(-s / 2, -s / 2);
      for (let x = 2.6; x < 18.5; x += 1) g.fillRect(x * M, .4 * M, .5 * M, 3 * M);
      g.fillRect(2.6 * M, 4 * M, 7.9 * M, .4 * M); g.restore(); }
  });
  return { day, lit: glow, grass, street, cross };
}

// Map a material's texture by world position instead of UVs, so stretched instanced boxes keep the right scale.
// Walls use (x or z, y), tops use (x, z). roofColor: plain colour on top faces (no windows on roofs).
export function worldMapped(mat, scale, roofColor) {
  mat.customProgramCacheKey = () => 'wuv' + (roofColor ? 'r' : '');
  mat.onBeforeCompile = sh => {
    sh.uniforms.uWS = { value: scale };
    sh.vertexShader = 'varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wpp = vec4( transformed, 1.0 ); vec3 wn = objectNormal;
      #ifdef USE_INSTANCING
        wpp = instanceMatrix * wpp; wn = mat3( instanceMatrix ) * wn;
      #endif
      vWP = ( modelMatrix * wpp ).xyz; vWN = normalize( mat3( modelMatrix ) * wn );`);
    sh.fragmentShader = 'uniform float uWS; varying vec3 vWP; varying vec3 vWN;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `vec2 wuv = ( abs( vWN.y ) > .5 ? vWP.xz : ( abs( vWN.x ) > abs( vWN.z ) ? vec2( vWP.z, vWP.y ) : vWP.xy ) ) * uWS; float isTop = step( .5, abs( vWN.y ) );
        diffuseColor.rgb *= ${roofColor ? `mix( texture2D( map, wuv ).rgb, vec3( ${roofColor} ), isTop )` : 'texture2D( map, wuv ).rgb'};`)
      .replace('#include <emissivemap_fragment>', '#ifdef USE_EMISSIVEMAP\n totalEmissiveRadiance *= texture2D( emissiveMap, wuv ).rgb * ( 1. - isTop );\n#endif');
  };
  return mat;
}

// Ground: break up the tiling with a second, rotated sample and a slow brightness/colour noise
export function groundMaterial(map) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, map, roughness: 1 });
  m.onBeforeCompile = sh => {
    sh.fragmentShader = `float gh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }\n` + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec2 guv = vMapUv;
      vec3 t2 = texture2D( map, mat2( .8, -.6, .6, .8 ) * guv * .37 + .21 ).rgb;
      float mn = gn( guv * .35 ) * .6 + gn( guv * 1.3 ) * .4;
      diffuseColor.rgb = mix( diffuseColor.rgb, t2 * diffuse, .45 ) * mix( vec3( .8, .78, .76 ), vec3( 1.12, 1.08, 1. ), mn );`);
  };
  return m;
}

// Control room: panel fronts, floor, screens. One canvas each, drawn once.
export function roomTextures() {
  const T = {}, txt = (g, t, x, y, px, c = '#111', al = 'left') => { g.fillStyle = c; g.font = `bold ${px}px sans-serif`; g.textAlign = al; g.fillText(t, x, y); };
  T.floor = make(256, (g, s) => { g.fillStyle = '#bcb8ae'; g.fillRect(0, 0, s, s); for (let i = 0; i < s * s / 3; i++) { g.fillStyle = ['#b2aea4', '#c6c2b8', '#aaa69c', '#d0ccc2'][(rnd() * 4) | 0]; g.fillRect(rnd() * s, rnd() * s, 1, 1); } g.fillStyle = 'rgba(70,66,60,.45)'; for (const k of [0, s / 2]) { g.fillRect(k, 0, 2, s); g.fillRect(0, k, s, 2); } });
  // relay panel: grey cabinet, glazed door, four rows of protection IEDs with LCDs and LEDs, label plate
  T.relay = make2(256, 512, (g, w, h) => {
    g.fillStyle = '#c9cac5'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 3; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#f4f4f0'; g.fillRect(70, 22, 116, 26); txt(g, '=R1  LINE B 400 kV', 128, 40, 12, '#111', 'center');
    g.fillStyle = 'rgba(40,50,60,.25)'; g.fillRect(24, 60, w - 48, 360);
    for (let r = 0; r < 4; r++) {
      const y = 72 + r * 86; g.fillStyle = '#3a3d42'; g.fillRect(34, y, w - 68, 74);
      g.fillStyle = '#7fd0a0'; g.fillRect(46, y + 10, 80, 30); g.fillStyle = 'rgba(0,40,20,.6)'; for (let k = 0; k < 3; k++) g.fillRect(50, y + 15 + k * 8, 40 + rnd() * 30, 3);
      for (let k = 0; k < 8; k++) { g.fillStyle = k === 0 ? '#4cff6a' : k === 1 && r === 2 ? '#ffc400' : '#4a3a3a'; g.beginPath(); g.arc(144 + (k % 4) * 14, y + 16 + ((k / 4) | 0) * 14, 4, 0, 6.3); g.fill(); }
      for (let k = 0; k < 4; k++) { g.fillStyle = '#5a5e64'; g.fillRect(48 + k * 22, y + 50, 16, 14); }
      g.fillStyle = '#d8d8d0'; g.fillRect(150, y + 50, 50, 14);
    }
    g.fillStyle = '#9fa19b'; g.fillRect(w - 30, 220, 8, 60);
    for (let k = 0; k < 10; k++) { g.fillStyle = '#3c3f44'; g.fillRect(30 + k * 20, 440, 14, 40); }
  });
  T.rtu = make2(256, 512, (g, w, h) => {
    g.fillStyle = '#2c8f8a'; g.fillRect(0, 0, w, h); g.fillStyle = '#25282d'; g.fillRect(16, 40, w - 32, h - 70);
    txt(g, 'RTU', 22, 30, 18, '#e8fffb');
    for (let c = 0; c < 3; c++) { const y = 60 + c * 140; g.fillStyle = '#3a3e44'; g.fillRect(26, y, w - 52, 120); for (let k = 0; k < 11; k++) { const x = 32 + k * 18; g.fillStyle = '#50555c'; g.fillRect(x, y + 6, 14, 108); g.fillStyle = rnd() < .8 ? '#4cff6a' : '#ffb020'; g.fillRect(x + 4, y + 12, 6, 4); g.fillStyle = rnd() < .5 ? '#4cff6a' : '#2a2a2a'; g.fillRect(x + 4, y + 20, 6, 4); g.fillStyle = '#1e1f22'; g.fillRect(x + 3, y + 80, 8, 20); } }
  });
  T.pmu = make2(256, 512, (g, w, h) => {
    g.fillStyle = '#3a5d8c'; g.fillRect(0, 0, w, h); g.fillStyle = '#23262b'; g.fillRect(16, 30, w - 32, h - 60);
    g.fillStyle = '#111'; g.fillRect(28, 50, w - 56, 70); txt(g, '21:56:42', 128, 100, 38, '#ff3b2a', 'center'); txt(g, 'GPS CLOCK · UTC+2 · LOCKED', 128, 140, 11, '#c8d8ff', 'center');
    g.fillStyle = '#3a3e44'; g.fillRect(28, 170, w - 56, 110); txt(g, 'PMU', 40, 196, 16, '#e8eefc'); for (let k = 0; k < 6; k++) { g.fillStyle = k < 4 ? '#4cff6a' : '#2a2a2a'; g.beginPath(); g.arc(50 + k * 26, 240, 5, 0, 6.3); g.fill(); }
    g.fillStyle = '#3a3e44'; g.fillRect(28, 300, w - 56, 80); for (let k = 0; k < 8; k++) { g.fillStyle = '#15171a'; g.fillRect(38 + k * 22, 320, 16, 12); }
    g.strokeStyle = '#111'; g.lineWidth = 5; g.beginPath(); g.moveTo(200, 50); g.quadraticCurveTo(240, 20, 230, 0); g.stroke();
  });
  T.gw = make2(256, 512, (g, w, h) => {
    g.fillStyle = '#4a5058'; g.fillRect(0, 0, w, h); g.fillStyle = '#1f2226'; g.fillRect(16, 30, w - 32, h - 60);
    for (let u = 0; u < 4; u++) { const y = 50 + u * 60; g.fillStyle = '#34383e'; g.fillRect(24, y, w - 48, 44); for (let k = 0; k < 12; k++) { g.fillStyle = '#0d0e10'; g.fillRect(30 + k * 16, y + 18, 12, 10); g.fillStyle = rnd() < .7 ? '#4cff6a' : '#ffb020'; g.fillRect(32 + k * 16, y + 10, 3, 3); } }
    g.fillStyle = '#d9d9d2'; g.fillRect(24, 300, w - 48, 40); for (let k = 0; k < 12; k++) { g.fillStyle = '#2a2c30'; g.fillRect(30 + k * 16, 314, 10, 10); }
    g.strokeStyle = '#f2c400'; g.lineWidth = 3; for (let k = 0; k < 9; k++) { g.beginPath(); g.moveTo(35 + k * 16, 340); g.bezierCurveTo(35 + k * 16, 400 + k * 6, 128, 380, 128 + (k - 4) * 5, h - 30); g.stroke(); }
  });
  T.batt = make2(512, 160, (g, w, h) => {
    g.fillStyle = '#2a2c30'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 10; c++) { const x = 8 + c * 50, y = 10 + r * 74; g.fillStyle = '#d9d9d4'; g.fillRect(x, y, 44, 64); g.fillStyle = '#c0392b'; g.fillRect(x + 6, y + 4, 8, 6); g.fillStyle = '#111'; g.fillRect(x + 30, y + 4, 8, 6); g.fillStyle = 'rgba(0,0,0,.15)'; g.fillRect(x, y + 20, 44, 2); }
  });
  T.wood = make(128, (g, s) => { g.fillStyle = '#8a7a66'; g.fillRect(0, 0, s, s); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(60,45,30,${.05 + rnd() * .08})`; g.fillRect(0, rnd() * s, s, 1 + rnd() * 2); } });
  // SCADA screen: the station single-line diagram, dark theme, as dispatch software shows it
  T.scada = make2(256, 160, (g, w, h) => {
    g.fillStyle = '#0d1520'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b2838'; g.fillRect(0, 0, w, 16); txt(g, 'CHISINAU 400/330 kV · SLD', 6, 12, 9, '#9fb6d4');
    g.strokeStyle = '#ff5a4a'; g.lineWidth = 2; g.beginPath(); g.moveTo(20, 40); g.lineTo(236, 40); g.stroke();
    g.strokeStyle = '#4ab0ff'; g.beginPath(); g.moveTo(20, 100); g.lineTo(236, 100); g.moveTo(20, 112); g.lineTo(236, 112); g.stroke();
    for (let k = 0; k < 6; k++) { const x = 34 + k * 38; g.strokeStyle = k < 2 ? '#ff5a4a' : '#4ab0ff'; g.beginPath(); g.moveTo(x, k < 2 ? 40 : 100); g.lineTo(x, k < 2 ? 100 : 145); g.stroke(); g.fillStyle = k === 4 ? '#e8e8e8' : '#3cff8a'; g.fillRect(x - 5, (k < 2 ? 64 : 124) - 5, 10, 10); txt(g, (300 + k * 17) + ' MW', x, k < 2 ? 58 : 156, 7, '#9fb6d4', 'center'); }
  });
  return T;
}

// Soil, rubble, brick, limestone and tyre surfaces for the piles and the site-gate debris
export function pileTextures() {
  const T = {};
  // shaded lump: light upper-left edge, dark lower-right, so clods and chunks read as 3D
  const lump = (g, x, y, rx, ry, c, a = rnd() * 3) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(rx * .18, ry * .22, rx, ry, 0, 0, 6.3); g.fill(); g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 6.3); g.fill(); g.fillStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.ellipse(-rx * .25, -ry * .3, rx * .55, ry * .45, 0, 0, 6.3); g.fill(); g.restore(); };
  const shard = (g, x, y, r, c) => { const n = 4 + ((rnd() * 3) | 0), pts = []; for (let k = 0; k < n; k++) { const a = k / n * 6.3 + rnd() * .6, d = r * (.6 + rnd() * .5); pts.push([x + Math.cos(a) * d, y + Math.sin(a) * d]); }
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); pts.forEach(([px, py], k) => k ? g.lineTo(px + r * .2, py + r * .25) : g.moveTo(px + r * .2, py + r * .25)); g.fill();
    g.fillStyle = c; g.beginPath(); pts.forEach(([px, py], k) => k ? g.lineTo(px, py) : g.moveTo(px, py)); g.fill(); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1; g.beginPath(); g.moveTo(...pts[0]); g.lineTo(...pts[1]); g.stroke(); };
  T.soil = make(512, (g, s) => {
    g.fillStyle = '#5b4736'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < s * s / 3; i++) { g.fillStyle = ['#4f3d2e', '#664f3c', '#715a45', '#45362a'][(rnd() * 4) | 0]; g.fillRect(rnd() * s, rnd() * s, 1, 1); }
    for (let i = 0; i < 900; i++) lump(g, rnd() * s, rnd() * s, 2 + rnd() * 9, 2 + rnd() * 7, ['#6a523e', '#5e4835', '#7a624b', '#574333', '#836b52'][(rnd() * 5) | 0]);
    for (let i = 0; i < 160; i++) lump(g, rnd() * s, rnd() * s, 1.5 + rnd() * 3.5, 1.2 + rnd() * 3, ['#9a9284', '#b0a796', '#7f786c'][(rnd() * 3) | 0]);
    g.strokeStyle = 'rgba(160,140,100,.5)'; g.lineWidth = .8; for (let i = 0; i < 40; i++) { const x = rnd() * s, y = rnd() * s; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (rnd() - .5) * 30, y + (rnd() - .5) * 30, x + (rnd() - .5) * 40, y + (rnd() - .5) * 40); g.stroke(); }
  }, [3, 3]);
  T.rubble = make(512, (g, s) => {
    g.fillStyle = '#9a9288'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < s * s / 3; i++) { g.fillStyle = ['#8f877d', '#a59d92', '#857d73', '#b0a89c'][(rnd() * 4) | 0]; g.fillRect(rnd() * s, rnd() * s, 1, 1); }
    for (let i = 0; i < 420; i++) shard(g, rnd() * s, rnd() * s, 3 + rnd() * 14, rnd() < .45 ? ['#9b4a3a', '#8a4032', '#a85a46', '#7c3a2e'][(rnd() * 4) | 0] : ['#b6b2aa', '#a8a49c', '#c4c0b6', '#9a968e'][(rnd() * 4) | 0]);
    for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(235,238,240,.85)'; g.beginPath(); g.ellipse(rnd() * s, rnd() * s, 3 + rnd() * 10, 2 + rnd() * 6, rnd() * 3, 0, 6.3); g.fill(); }
  }, [2, 2]);
  T.brick = make2(128, 64, (g, w, h) => {
    g.fillStyle = '#9c4b39'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < w * h / 2; i++) { g.fillStyle = ['#8e4333', '#a95744', '#7f3b2d', '#b4624d', '#6e3327'][(rnd() * 5) | 0]; g.fillRect(rnd() * w, rnd() * h, 1, 1); }
    g.fillStyle = 'rgba(205,198,185,.75)'; g.fillRect(0, 0, w, 4); g.fillRect(0, 0, 3, h); g.fillRect(w - 6, 20, 6, 18);
    g.fillStyle = 'rgba(60,30,20,.35)'; for (let i = 0; i < 6; i++) g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 2 + rnd() * 3);
  });
  T.rock = make(256, (g, s) => {
    g.fillStyle = '#b9b1a2'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < s * s / 2; i++) { g.fillStyle = ['#aea697', '#c3bbac', '#a39b8c', '#cdc5b6', '#968e80'][(rnd() * 5) | 0]; g.fillRect(rnd() * s, rnd() * s, 1, 1); }
    for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(70,62,52,${.2 + rnd() * .3})`; g.beginPath(); g.ellipse(rnd() * s, rnd() * s, 1 + rnd() * 3, 1 + rnd() * 2, 0, 0, 6.3); g.fill(); }
    for (let i = 0; i < 25; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '120,125,90' : '90,85,70'},.25)`; g.beginPath(); g.ellipse(rnd() * s, rnd() * s, 4 + rnd() * 14, 3 + rnd() * 10, rnd() * 3, 0, 6.3); g.fill(); }
    g.strokeStyle = 'rgba(60,55,48,.45)'; g.lineWidth = 1; for (let i = 0; i < 8; i++) { let x = rnd() * s, y = rnd() * s; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (rnd() - .5) * 30; y += (rnd() - .5) * 30; g.lineTo(x, y); } g.stroke(); }
  });
  T.tyre = make2(256, 64, (g, w, h) => {
    g.fillStyle = '#1d1d20'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { g.fillStyle = '#2b2b2f'; g.fillRect(x, 8, 10, 20); g.fillRect(x + 6, 36, 10, 20); }
    for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(140,125,105,.25)'; g.fillRect(rnd() * w, rnd() * h, 1, 1); }
  }, [8, 1]);
  return T;
}

// Signs at the construction gate, with the wording seen in your video (IMG_1460)
export function siteSigns() {
  const T = {};
  const fit = (g, t, x, y, maxW, px, weight = 'bold') => { let p = px; do { g.font = `${weight} ${p}px "Arial Narrow", Arial, sans-serif`; p -= 1; } while (g.measureText(t).width > maxW && p > 8); g.fillText(t, x, y); };
  const lines = (g, arr, x, y, maxW, px, lh) => arr.forEach((t, i) => fit(g, t, x, y + i * lh, maxW, px));
  const tri = (g, x, y, r, fill = '#f2c400') => { g.fillStyle = '#111'; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * .95, y + r * .65); g.lineTo(x - r * .95, y + r * .65); g.closePath(); g.fill(); g.fillStyle = fill; g.beginPath(); g.moveTo(x, y - r * .78); g.lineTo(x + r * .76, y + r * .53); g.lineTo(x - r * .76, y + r * .53); g.closePath(); g.fill(); };
  const bolt = (g, x, y, r) => { g.fillStyle = '#111'; g.beginPath(); g.moveTo(x + r * .12, y - r * .55); g.lineTo(x - r * .22, y + r * .05); g.lineTo(x + r * .02, y + r * .05); g.lineTo(x - r * .14, y + r * .5); g.lineTo(x + r * .24, y - r * .12); g.lineTo(x, y - r * .12); g.closePath(); g.fill(); };
  const noCircle = (g, x, y, r) => { g.strokeStyle = '#d0202a'; g.lineWidth = r * .18; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.stroke(); g.beginPath(); g.moveTo(x - r * .7, y - r * .7); g.lineTo(x + r * .7, y + r * .7); g.stroke(); };
  const glyph = (g, k, x, y, r) => { g.fillStyle = '#111'; g.strokeStyle = '#111'; g.lineWidth = r * .1;
    if (k === 'works') { g.fillRect(x - r * .07, y - r * .35, r * .14, r * .45); g.beginPath(); g.arc(x, y + r * .28, r * .08, 0, 6.3); g.fill(); }
    if (k === 'electric') bolt(g, x, y + r * .05, r);
    if (k === 'trip') { g.beginPath(); g.arc(x + r * .2, y - r * .32, r * .09, 0, 6.3); g.fill(); g.beginPath(); g.moveTo(x + r * .1, y - r * .2); g.lineTo(x - r * .15, y + r * .1); g.lineTo(x - r * .4, y + r * .05); g.moveTo(x - r * .15, y + r * .1); g.lineTo(x + r * .05, y + r * .35); g.stroke(); g.fillRect(x - r * .5, y + r * .38, r, r * .06); }
    if (k === 'forklift' || k === 'truck') { g.fillRect(x - r * .4, y - r * .05, r * .6, r * .28); g.fillRect(x - r * .1, y - r * .3, r * .22, r * .25); g.beginPath(); g.arc(x - r * .25, y + r * .3, r * .1, 0, 6.3); g.arc(x + r * .1, y + r * .3, r * .1, 0, 6.3); g.fill(); if (k === 'forklift') { g.fillRect(x + r * .25, y - r * .4, r * .05, r * .7); g.fillRect(x + r * .25, y + r * .25, r * .25, r * .05); } }
    if (k === 'ladder') { for (const dx of [-.15, .15]) g.fillRect(x + dx * r, y - r * .5, r * .05, r); for (let i = 0; i < 4; i++) g.fillRect(x - r * .15, y - r * .4 + i * r * .25, r * .3, r * .04); }
    if (k === 'excavator') { g.fillRect(x - r * .45, y + r * .1, r * .5, r * .2); g.fillRect(x - r * .35, y - r * .15, r * .3, r * .25); g.beginPath(); g.moveTo(x, y); g.lineTo(x + r * .35, y - r * .35); g.lineTo(x + r * .45, y + r * .1); g.stroke(); }
    if (k === 'bottle') { g.fillRect(x - r * .12, y - r * .1, r * .24, r * .5); g.fillRect(x - r * .05, y - r * .4, r * .1, r * .3); }
    if (k === 'helmet') { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y + r * .1, r * .45, Math.PI, 0); g.fill(); g.fillRect(x - r * .55, y + r * .08, r * 1.1, r * .1); }
    if (k === 'glasses') { g.strokeStyle = '#fff'; g.lineWidth = r * .1; for (const dx of [-.22, .22]) { g.beginPath(); g.arc(x + dx * r, y, r * .17, 0, 6.3); g.stroke(); } }
    if (k === 'boot') { g.fillStyle = '#fff'; g.fillRect(x - r * .15, y - r * .4, r * .3, r * .6); g.fillRect(x - r * .15, y + r * .1, r * .5, r * .2); }
    if (k === 'glove') { g.fillStyle = '#fff'; g.fillRect(x - r * .25, y - r * .1, r * .45, r * .45); for (let i = 0; i < 4; i++) g.fillRect(x - r * .25 + i * r * .12, y - r * .42, r * .08, r * .34); }
    if (k === 'vest') { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x - r * .35, y - r * .4); g.lineTo(x - r * .1, y - r * .4); g.lineTo(x, y - r * .1); g.lineTo(x + r * .1, y - r * .4); g.lineTo(x + r * .35, y - r * .4); g.lineTo(x + r * .35, y + r * .45); g.lineTo(x - r * .35, y + r * .45); g.fill(); }
    if (k === 'ear') { g.strokeStyle = '#fff'; g.lineWidth = r * .1; g.beginPath(); g.arc(x, y, r * .35, Math.PI, 0); g.stroke(); g.fillStyle = '#fff'; for (const dx of [-.38, .38]) g.fillRect(x + dx * r - r * .1, y - r * .05, r * .2, r * .3); }
  };
  // banner 2.3 × 1.85 m
  T.banner = make2(1024, 824, (g, w, h) => {
    g.fillStyle = '#fbfbf8'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c9c9c4'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
    noCircle(g, 120, 118, 82); g.fillStyle = '#111'; g.beginPath(); g.ellipse(120, 132, 34, 44, 0, 0, 6.3); g.fill(); for (let i = 0; i < 4; i++) g.fillRect(90 + i * 17, 60, 12, 50); g.fillRect(150, 108, 34, 12);
    g.fillStyle = '#111'; g.textAlign = 'center'; lines(g, ['ESTE STRICT INTERZISĂ', 'INTRAREA PERSOANELOR', 'STRĂINE ÎN ȘANTIER'], 600, 82, 760, 62, 66);
    const cols = [150, 390, 630, 870];
    [['works', 'LUCRĂRI', 'ÎN CURS'], ['electric', 'PERICOL', 'ELECTRIC'], ['trip', 'PERICOL DE', 'ÎMPIEDICARE'], ['forklift', 'VEHICULE DE', 'MANIPULARE']].forEach(([k, a, b], i) => { tri(g, cols[i], 300, 72); glyph(g, k, cols[i], 318, 60); g.fillStyle = '#111'; lines(g, [a, b], cols[i], 390, 220, 30, 32); });
    [['truck', ['VEHICULE DE', 'TRANSPORT', 'MARFĂ'], 'tri'], ['ladder', ['INTERZIS A SE URCA /', 'COBORÎ ÎN AFARA', 'SCHELEI'], 'no'], ['excavator', ['INTERZIS A TRECE SAU', 'STAȚIONA ÎN RAZA DE', 'ACȚIUNE A EXCAVATORULUI'], 'no'], ['bottle', ['INTERZIS', 'CONSUMUL DE', 'BĂUTURI ALCOOLICE'], 'no']].forEach(([k, t, kind], i) => {
      if (kind === 'tri') { tri(g, cols[i], 490, 66); glyph(g, k, cols[i], 506, 54); } else { glyph(g, k, cols[i], 490, 54); noCircle(g, cols[i], 490, 56); }
      g.fillStyle = '#111'; lines(g, t, cols[i], 586, 225, 24, 26);
    });
    ['helmet', 'glasses', 'ear', 'vest', 'glove', 'boot'].forEach((k, i) => { const x = 110 + i * 160; g.fillStyle = '#1d5fa8'; g.beginPath(); g.arc(x, 712, 50, 0, 6.3); g.fill(); glyph(g, k, x, 712, 50); });
    g.fillStyle = '#111'; fit(g, 'ESTE OBLIGATORIE PURTAREA ECHIPAMENTULUI DE PROTECȚIE', w / 2, 800, 960, 30);
  });
  // "please close the gate" note in RO / EN / RU, 0.9 × 0.55 m
  T.note = make2(720, 440, (g, w, h) => {
    g.fillStyle = '#f7f6f1'; g.fillRect(0, 0, w, h); g.strokeStyle = '#a33'; g.lineWidth = 8; g.strokeRect(14, 14, w - 28, h - 28);
    g.fillStyle = '#1a1a1a'; g.textAlign = 'center';
    [['VĂ RUGĂM ÎNCHIDEȚI POARTA!', 34], ['VĂ RUGĂM PĂSTRAȚI POARTA ÎNCHISĂ TOT TIMPUL!', 24], ['PLEASE CLOSE THE GATE!', 34], ['PLEASE KEEP THE GATE CLOSED AT ALL TIMES!', 24], ['ПОЖАЛУЙСТА, ЗАКРОЙТЕ ВОРОТА!', 34], ['ПОЖАЛУЙСТА, ДЕРЖИТЕ ВОРОТА ЗАКРЫТЫМИ ВСЕГДА!', 22]]
      .forEach(([t, px], i) => fit(g, t, w / 2, 78 + i * 62 + (i % 2 ? -14 : 0), w - 70, px));
  });
  // high-voltage plate, 0.45 × 0.75 m
  T.hv = make2(300, 500, (g, w, h) => {
    g.fillStyle = '#fafaf6'; g.fillRect(0, 0, w, h); g.strokeStyle = '#999'; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = '#111'; g.textAlign = 'left'; fit(g, 'BL', 18, 40, 60, 26);
    tri(g, w / 2, 175, 120); bolt(g, w / 2, 195, 110);
    g.fillStyle = '#f2c400'; g.fillRect(16, 320, w - 32, 160); g.strokeStyle = '#111'; g.lineWidth = 4; g.strokeRect(16, 320, w - 32, 160);
    g.fillStyle = '#111'; g.textAlign = 'center'; lines(g, ['ÎNALTĂ', 'TENSIUNE', 'HIGH', 'VOLTAGE'], w / 2, 360, w - 50, 34, 36);
  });
  // small warning triangle on the fence panels (photos): 0.35 m
  T.fsign = make(256, (g, s) => { g.fillStyle = '#e9e6dc'; g.fillRect(0, 0, s, s); tri(g, s / 2, s * .55, s * .45); bolt(g, s / 2, s * .62, s * .42); });
  return T;
}



// Farm fields around the station, late autumn (from the satellite view). Each tile is 24 m, mapped by world position.
// dir 'x': rows run east-west; 'z': rows run north-south.
export function fieldTextures() {
  const S = 512, M = S / 24, rows = (g, every, fn, dir) => { for (let k = 0; k * every * M < S; k++) { const c = k * every * M; dir === 'x' ? fn(0, c, S, every * M) : fn(c, 0, every * M, S); } };
  const speckle = (g, n, cols, r0, r1) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[(rnd() * cols.length) | 0]; g.fillRect(rnd() * S, rnd() * S, r0 + rnd() * (r1 - r0), r0 + rnd() * (r1 - r0)); } };
  const ploughed = dir => make(S, g => {
    g.fillStyle = '#56412f'; g.fillRect(0, 0, S, S);
    rows(g, .8, (x, y, w, h) => { const lg = dir === 'x' ? g.createLinearGradient(0, y, 0, y + h) : g.createLinearGradient(x, 0, x + w, 0);
      lg.addColorStop(0, '#3d2d21'); lg.addColorStop(.35, '#6b533d'); lg.addColorStop(.6, '#5e4734'); lg.addColorStop(1, '#3d2d21'); g.fillStyle = lg; g.fillRect(x, y, w, h); }, dir);
    speckle(g, 5000, ['rgba(40,28,20,.5)', 'rgba(120,98,74,.45)', 'rgba(80,62,46,.5)'], 1, 4);
    speckle(g, 30, ['rgba(30,22,16,.12)', 'rgba(110,90,66,.1)'], 30, 90);
  });
  const stubble = dir => make(S, g => {
    g.fillStyle = '#9a8558'; g.fillRect(0, 0, S, S);
    speckle(g, 40, ['rgba(110,90,60,.18)', 'rgba(160,140,96,.15)'], 30, 100);
    rows(g, .45, (x, y, w, h) => { g.fillStyle = 'rgba(92,74,48,.55)'; dir === 'x' ? g.fillRect(x, y, w, 2) : g.fillRect(x, y, 2, h); }, dir);
    for (let i = 0; i < 9000; i++) { const x = rnd() * S, y = rnd() * S, l = 2 + rnd() * 4, a = dir === 'x' ? (rnd() - .5) * .8 : 1.57 + (rnd() - .5) * .8; g.strokeStyle = ['#c4ad78', '#b39c68', '#8d7650', '#d2bd88'][(rnd() * 4) | 0]; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  });
  const wheat = dir => make(S, g => {
    g.fillStyle = '#5a4733'; g.fillRect(0, 0, S, S);
    speckle(g, 3000, ['rgba(40,30,22,.4)', 'rgba(110,92,70,.35)'], 1, 3);
    rows(g, .5, (x, y, w, h) => { for (let t = 0; t < S; t += 2 + rnd() * 3) { g.fillStyle = ['#6d8c3f', '#5f7d36', '#7f9a4c', '#55702f'][(rnd() * 4) | 0]; const j = (rnd() - .5) * 3; dir === 'x' ? g.fillRect(t, y + j, 2, 3 + rnd() * 2) : g.fillRect(x + j, t, 3 + rnd() * 2, 2); } }, dir);
  });
  // orchard floor: dry grass between the rows, bare soil strips under the trees (rows every 4 m, along z)
  const orchard = make(S, g => {
    g.fillStyle = '#7b7152'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 7000; i++) { g.fillStyle = ['#8a8060', '#6d6446', '#958a66', '#5f5a3e'][(rnd() * 4) | 0]; g.fillRect(rnd() * S, rnd() * S, 1.5, 3); }
    for (let k = 0; k < 6; k++) { const c = k * 4 * M; g.fillStyle = 'rgba(78,60,42,.85)'; g.fillRect(c - .7 * M, 0, 1.4 * M, S); }
  });
  return { ploughedX: ploughed('x'), ploughedZ: ploughed('z'), stubbleZ: stubble('z'), stubbleX: stubble('x'), wheatX: wheat('x'), orchard };
}

// Late-autumn tree parts as cut-out cards: a fan of fine twigs, a sprinkle of dry leaves, and a small bare fruit tree.
export function treeCards() {
  const twigs = make(256, (g, s) => {
    g.clearRect(0, 0, s, s); g.lineCap = 'round';
    const br = (x, y, a, l, w, d) => { const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; g.strokeStyle = d < 2 ? '#3a312a' : '#4a4038'; g.globalAlpha = d < 3 ? 1 : .8; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); if (d < 5) for (let k = 0; k < 2 + (rnd() < .3); k++) br(x2, y2, a + (rnd() - .5) * 1.2, l * (.6 + rnd() * .2), Math.max(.5, w * .6), d + 1); };
    for (let k = 0; k < 3; k++) br(s / 2 + (rnd() - .5) * 30, s, -1.57 + (rnd() - .5) * .9, s * .28, 2.2, 0); g.globalAlpha = 1;
  });
  const leaves = make(256, (g, s) => {
    g.clearRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * s * .46, x = s / 2 + Math.cos(a) * d, y = s / 2 + Math.sin(a) * d;
      g.fillStyle = ['#b8862f', '#9c6a28', '#c9a043', '#7d5a2a', '#a37d3a'][(rnd() * 5) | 0]; g.beginPath(); g.ellipse(x, y, 3 + rnd() * 3, 1.6 + rnd() * 1.5, rnd() * 3, 0, 6.3); g.fill(); }
  });
  const fruit = make(256, (g, s) => {
    g.clearRect(0, 0, s, s); g.lineCap = 'round';
    g.strokeStyle = '#4b4037'; g.lineWidth = 7; g.beginPath(); g.moveTo(s / 2, s); g.lineTo(s / 2, s * .62); g.stroke();
    const br = (x, y, a, l, w, d) => { const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; g.strokeStyle = '#54483e'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); if (d < 5) for (let k = 0; k < 2; k++) br(x2, y2, a + (k ? .5 : -.5) + (rnd() - .5) * .5, l * .7, Math.max(.7, w * .62), d + 1); };
    for (const a of [-2.3, -1.9, -1.57, -1.2, -.8]) br(s / 2, s * .64, a, s * .17, 4.5, 0);
  });
  return { twigs, leaves, fruit };
}
