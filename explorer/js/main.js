import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { REG } from './kit.js';
import { buildWorld, L, SUN_DIR } from './world.js';
import { KINDS, TAGS, LEGEND, GLOSSARY } from './info.js';
import { createSim } from './sim.js';
import { STOPS, ATTACK } from './tour.js';
import { createSchematic } from './schematic.js';

const STAGE = 3;
const $ = s => document.querySelector(s);
const mobile = matchMedia('(pointer:coarse)').matches || innerWidth < 700;
// embedded in the GridGuard website (?embed=1, inside its overlay)
const Q = new URLSearchParams(location.search), EMBED = Q.get('embed') === '1' && parent !== window;
let lastSentGG = null;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- renderer, scene, camera ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.75 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('#scene').appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(new THREE.Color(0xd9c3bd), 320, 1500);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, .5, 5000);
const SUN = SUN_DIR;
{
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vD; uniform vec3 sun;
      float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hs(i), hs(i+vec2(1,0)), f.x), mix(hs(i+vec2(0,1)), hs(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++){ v += a*vn(p); p *= 2.03; a *= .5; } return v; }
      void main(){ float h = max(vD.y, 0.);
        vec3 zen = vec3(.36,.42,.55), mid = vec3(.64,.68,.77), hor = vec3(.88,.78,.77);
        vec3 c = mix(hor, mid, smoothstep(0., .18, h)); c = mix(c, zen, smoothstep(.15, .7, h));
        float s = max(dot(normalize(vec3(vD.x,0.,vD.z)), normalize(vec3(sun.x,0.,sun.z))), 0.);
        c += vec3(.35,.2,.06) * pow(s, 6.) * (1. - smoothstep(0., .25, h));
        vec2 uv = vD.xz / (vD.y + .08) * vec2(.55, 1.6);
        float n = fbm(uv * .9 + vec2(3.1, 7.7));
        float cl = smoothstep(.34, .7, n) * smoothstep(.0, .12, h); // overcast dusk with breaks, as in the photos
        vec3 ccol = mix(vec3(.38,.41,.5), vec3(.95,.67,.62), pow(s, 2.) * .75 + .22 * (1. - n));
        c = mix(c, ccol, cl * .9);
        if (vD.y < 0.) c = hor * .9;
        gl_FragColor = vec4(c, 1.); }`
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), m));
}
scene.add(new THREE.HemisphereLight(0xc6d1e4, 0x4d4236, 1.7));
const sun = new THREE.DirectionalLight(0xffd0b0, 2.2);
sun.position.copy(SUN).multiplyScalar(400); sun.target.position.set(0, 0, 0);
sun.castShadow = true; sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -190, right: 190, top: 190, bottom: -190, near: 10, far: 900 });
sun.shadow.bias = -.0006; sun.shadow.normalBias = .4;
scene.add(sun, sun.target);

const world = buildWorld(scene, { mobile });
const sim = createSim(scene, world, renderer);
const S = sim.S;
const schem = createSchematic(scene, S, mobile);

// ---------- controls and views ----------
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = .08; controls.maxPolarAngle = Math.PI * .58;
controls.minDistance = 4; controls.maxDistance = 1100; controls.screenSpacePanning = false;
const VIEWS = [
  { id: 'overview', name: 'Overview', sub: 'Whole site from the south-west', p: [-175, 150, 215], t: [10, 0, 5] },
  { id: 'road', name: 'From the road', sub: 'Eye level, beside the fence', p: [-146, 1.7, -10], t: [-40, 8, 12] },
  { id: 'lineb', name: 'Line B arrives', sub: 'Tower to gantry', p: [22, 26, 205], t: [72, 16, 105] },
  { id: 'bay400', name: '400 kV bay', sub: 'Trap, CVT, arrester, switchgear', p: [112, 20, 102], t: [70, 6, 58] },
  { id: 'bank', name: 'Transformer bank', sub: 'Four units and firewalls', p: [6, 16, 52], t: [52, 5, 16] },
  { id: 'y330', name: '330 kV yard', sub: 'Double busbar and bays', p: [-38, 42, 22], t: [30, 6, -36] },
  { id: 'y110', name: '110 kV yard', sub: 'Feeders to the city', p: [-48, 26, 80], t: [-90, 4, 36] },
  { id: 'bld', name: 'Control building', sub: 'Where every cable ends', p: [-72, 26, -44], t: [-96, 1, -67] },
  { id: 'city', name: 'City side', sub: 'What the station feeds', p: [-250, 70, 130], t: [-440, 20, 20] },
];
const ACAM = { city: [[-250, 70, 130], [-440, 20, 20]], data: [[40, 115, 125], [0, 0, -10]], cb: [[63, 12, 27], [72, 6, 47]], wide: [[150, 190, 260], [-150, 0, -60]] };
let tween = null;
// camera moves orbit around the subject: the target slides, the offset turns on a sphere (shortest way round)
function flyTo(p, t, dur = 1.4) {
  const p1 = new THREE.Vector3(...p), t1 = new THREE.Vector3(...t), s0 = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)), s1 = new THREE.Spherical().setFromVector3(p1.clone().sub(t1));
  let dth = s1.theta - s0.theta; dth -= Math.round(dth / (2 * Math.PI)) * 2 * Math.PI;
  tween = { s0, s1, dth, t0: controls.target.clone(), t1, s: performance.now(), d: reduce ? 1 : dur * 1000 };
}
const _sp = new THREE.Spherical();
controls.addEventListener('start', () => { tween = null; });
camera.position.set(...VIEWS[0].p); controls.target.set(...VIEWS[0].t);

// ---------- labels: static ones from the registry, plus live tags such as OPEN ----------
const labelsEl = $('#labels');
const showGroup = { main: () => true, minor: () => true, interior: () => S.cut, gg: () => S.gg, vuln: () => S.vulnOn, xray: () => S.xray };
const labels = REG.labels.map(l => { const el = document.createElement('div'); el.className = 'lab' + (l.group === 'vuln' ? ' v' : l.group === 'gg' ? ' g' : l.group === 'note' ? ' note' : ''); el.textContent = l.text; if (REG.comps[l.id]) el.addEventListener('click', () => showComp(l.id)); labelsEl.appendChild(el); return Object.assign({ el, vis: true }, l); });
let showLabels = true;
const _v = new THREE.Vector3();
const tagEls = {};
function drawLabels() {
  const w = innerWidth, h = innerHeight, placed = [];
  const place = (pos, el, force) => {
    _v.copy(pos).project(camera); if (!(_v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05)) return false;
    const x = (_v.x * .5 + .5) * w, y = (-_v.y * .5 + .5) * h, bw = el._w ||= (el.offsetWidth || 90), r = { x0: x - bw / 2 - 4, x1: x + bw / 2 + 4, y0: y - 38, y1: y - 8 };
    if (!force && placed.some(p => r.x0 < p.x1 && r.x1 > p.x0 && r.y0 < p.y1 && r.y1 > p.y0)) return false;
    placed.push(r); el.style.transform = `translate(${x}px,${y}px) translate(-50%,calc(-100% - 10px))`; return true;
  };
  for (const id in S.tags) { const t = S.tags[id]; let el = tagEls[id]; if (!el) { el = tagEls[id] = document.createElement('div'); el.className = 'lab tag'; el.textContent = t.text; labelsEl.appendChild(el); } el.style.display = place(t.pos, el, true) ? '' : 'none'; }
  for (const id in tagEls) if (!S.tags[id]) { tagEls[id].remove(); delete tagEls[id]; }
  for (const l of labels) l.d = camera.position.distanceTo(l.pos);
  const order = labels.slice().sort((a, b) => (b.group === 'vuln' || b.group === 'gg') - (a.group === 'vuln' || a.group === 'gg') || a.d - b.d);
  for (const l of order) {
    const g = showGroup[l.group] || (() => true);
    let vis = (showLabels || l.group === 'vuln' || l.group === 'gg') && g() && l.d < (l.group === 'minor' || l.group === 'interior' || l.group === 'xray' ? 150 : 620);
    if (vis) vis = place(l.pos, l.el, false);
    if (l.vis !== vis) { l.el.style.display = vis ? '' : 'none'; l.vis = vis; }
  }
}

// ---------- highlight boxes ----------
const hlPool = [];
function highlight(ids) {
  hlPool.forEach(h => h.visible = false);
  let k = 0;
  for (const id of ids) {
    const b = new THREE.Box3(); REG.picks.filter(p => p.id === id).forEach(p => b.union(p.box)); if (b.isEmpty()) continue;
    let h = hlPool[k]; if (!h) { h = new THREE.Box3Helper(new THREE.Box3(), 0xffffff); h.material.depthTest = false; h.material.transparent = true; h.renderOrder = 9; scene.add(h); hlPool.push(h); }
    h.box.copy(b).expandByScalar(.6); h.visible = true; k++;
  }
}

// ---------- picking ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let down = null;
renderer.domElement.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || performance.now() - down.t > 500) return;
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  let best = null, bd = 1e9; const hit = new THREE.Vector3();
  if (schem.on && schem.simple) { const hp = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -schem.y), hit) && schem.hit(hit.x, hit.z); if (hp) showComp(hp); else if (mode !== 'tour') closeSheet(); return; }
  for (const p of REG.picks) {
    const c = REG.comps[p.id]; if (!c) continue;
    if (c.kind === 'vuln' && !S.vulnOn) continue; if (c.kind.startsWith('gg') && !S.gg) continue; if (['rtu', 'relay', 'pmu'].includes(c.kind) && !S.cut) continue;
    if (ray.ray.intersectBox(p.box, hit)) { const d = hit.distanceTo(ray.ray.origin) - (c.kind === 'vuln' ? 30 : 0); if (d < bd) { bd = d; best = p; } }
  }
  if (best) showComp(best.id); else if (mode !== 'tour') closeSheet();
});

// ---------- sheet ----------
const sheet = $('#sheet'); let mode = null, tourIx = -1, mini = false;
function openSheet(html, m) { if (tourIx >= 0) card.hidden = true; mode = m; sheet.innerHTML = `<div class="sc">${html}</div>`; sheet.hidden = false; sheet.classList.toggle('mini', false); sheet.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeSheet));  syncNav(); }
function closeSheet() { sheet.hidden = true; mode = null; if (tourIx < 0) highlight([]); else card.hidden = false; syncNav(); }
// nav menu: the tab of whatever is open stays pressed
function syncNav() { for (const [id, on] of [['#bTour', tourIx >= 0], ['#bViews', mode === 'views'], ['#bLayers', mode === 'layers'], ['#bSchem', schem.on], ['#bGloss', mode === 'gloss']]) $(id).setAttribute('aria-pressed', on); }
function showComp(id) {
  const c = REG.comps[id]; if (!c) return;
  highlight([id]);
  const back = tourIx >= 0 ? `<button data-back>Back to tour</button>` : '';
  if (c.vuln) {
    const v = c.vuln;
    openSheet(`<div class="row"><h2>${esc(v.title)}</h2><button class="close" data-close>Close</button></div>
      <div class="row"><span class="chip vchip"><i></i>${v.hw ? 'Hardware' : 'Software'}</span></div><p>${esc(v.text)}</p>
      <p class="ex"><b>Case.</b> ${esc(v.ex)}</p><p class="ggline"><b>GridGuard.</b> ${esc(v.gg)}</p>${back}`, 'info');
  } else {
    const k = KINDS[c.kind], t = TAGS[k.tag];
    openSheet(`<div class="row"><h2>${esc(c.name)}</h2><button class="close" data-close>Close</button></div>
      <div class="row"><button class="chip ${t.cls}" data-legend title="What does ${t.name} mean?"><i></i>${t.name}</button><span class="chip">${esc(k.name)}</span></div>
      <p>${esc(k.text)}</p>${k.dims ? `<p class="dims">${esc(k.dims)}</p>` : ''}<p class="dims">${esc(t.long)}</p>${back}`, 'info');
  }
  sheet.querySelector('[data-back]')?.addEventListener('click', () => renderStop());
  sheet.querySelector('[data-legend]')?.addEventListener('click', glossarySheet);
}

// ---------- layers ----------
const LAYERS = [['flow', 'Power flow'], ['data', 'Data network'], ['vuln', 'Vulnerabilities'], ['earth', 'Earth grid (x-ray)'], ['cut', 'Building cut-away'], ['mimic', 'Dispatcher screen'], ['labels', 'Labels'], ['fog', 'Fog (distance haze)']];
let mimicOn = false;
const sceneFog = scene.fog;
const layerOn = k => k === 'fog' ? !!scene.fog : k === 'flow' ? S.flowsOn : k === 'data' ? S.dataOn : k === 'vuln' ? S.vulnOn : k === 'earth' ? S.earthOn : k === 'cut' ? S.cut : k === 'mimic' ? mimicOn : showLabels;
const simSetLayer = sim.setLayer;
function setLayer(k, on) { if (k === 'fog') scene.fog = on ? sceneFog : null; else if (k === 'mimic') { mimicOn = on; drawHud(); } else if (k === 'labels') showLabels = on; else simSetLayer(k, on); }
sim.setLayer = setLayer; // tour demo buttons go through the same switch
function layersSheet() {
  openSheet(`<div class="row"><h2>Layers</h2><button class="close" data-close>Close</button></div><div class="toggles">${LAYERS.map(([k, n]) => `<label class="tg"><input type="checkbox" data-l="${k}" ${layerOn(k) ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div>`, 'layers');
  sheet.querySelectorAll('[data-l]').forEach(i => i.addEventListener('change', () => setLayer(i.dataset.l, i.checked)));
}

// ---------- tour ----------
let aStep = 0, autoTimer = null;
function enterStop(i) {
  tourIx = i; const st = STOPS[i]; aStep = 0; stopAuto();
  sim.attack.reset(); sim.demo.xray(false); S.level4 = false;
  if (st.gg !== undefined) setGG(st.gg);
  for (const [k] of LAYERS) if (k !== 'labels') setLayer(k, (st.on || []).includes(k));
  flyTo(st.cam.p, st.cam.t); highlight(st.hl || []);
  renderStop();
}
// ---------- tour card: docked in a corner, draggable, snaps to the nearest corner ----------
const card = $('#tourcard'), cardSc = card.querySelector('.tc-sc'), grip = card.querySelector('.grip');
const phoneDock = () => innerWidth <= 700, homeSpot = () => phoneDock() ? 'b' : 'bl';
let spot = homeSpot();
function setSpot(next) {
  const a = card.getBoundingClientRect(); spot = next;
  card.className = card.className.replace(/\bs-\w+/, 's-' + next); document.body.classList.toggle('dock-tr', next === 'tr');
  // FLIP: jump to the corner, then glide from where it was
  const b = card.getBoundingClientRect(); card.style.transition = 'none'; card.style.transform = `translate(${a.left - b.left}px, ${a.top - b.top}px)`;
  void card.offsetWidth; card.style.transition = ''; card.style.transform = '';
}
{ let d = null;
  grip.addEventListener('pointerdown', e => { grip.setPointerCapture(e.pointerId); card.style.transition = 'none'; d = { x: e.clientX, y: e.clientY }; });
  grip.addEventListener('pointermove', e => { if (d) card.style.transform = `translate(${e.clientX - d.x}px, ${e.clientY - d.y}px)`; });
  // the corner is picked by where the pointer lets go, so a tall card can still be thrown to a top corner
  const up = e => { if (!d) return; d = null; const cx = e.clientX < innerWidth / 2, cy = e.clientY < innerHeight / 2;
    setSpot(phoneDock() ? (cy ? 't' : 'b') : (cy ? 't' : 'b') + (cx ? 'l' : 'r')); };
  grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
  grip.addEventListener('dblclick', () => setSpot(homeSpot()));
  grip.addEventListener('keydown', e => { const k = { ArrowUp: 't', ArrowDown: 'b', ArrowLeft: 'l', ArrowRight: 'r' }[e.key]; if (!k) return; e.preventDefault();
    let v = spot.length === 1 ? spot : spot[0], h = spot.length === 1 ? 'l' : spot[1]; if (k === 't' || k === 'b') v = k; else h = k; setSpot(phoneDock() ? v : v + h); });
  addEventListener('resize', () => { if (phoneDock() !== (spot.length === 1)) setSpot(homeSpot()); });
}
const ICO = { prev: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3 5 8l5 5"/></svg>', next: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg>', play: '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4 2.5v11l9-5.5z"/></svg>', pause: '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z"/></svg>' };
function renderStop() {
  const st = STOPS[tourIx], n = STOPS.length, two = x => String(x).padStart(2, '0');
  const acts = (st.acts || []).map((a, k) => `<button class="gbtn on" data-a="${k}">${esc(a[0])}</button>`).join('');
  let atk = '';
  if (st.attack) {
    const s = ATTACK[aStep - 1], def = st.gg && S.cb.cb400 && aStep >= 6, playing = !!autoTimer;
    atk = `<div class="tc-atk"><div class="tc-lab">Attack · step ${aStep || 0} of 7</div>
      <div class="tdots atk${def ? ' def' : ''}" role="tablist" aria-label="Attack steps">${ATTACK.map((a, k) => `<button role="tab" data-go="${k + 1}" aria-selected="${aStep === k + 1}" class="${aStep === k + 1 ? 'now' : k < aStep ? 'done' : ''}" title="${k + 1}. ${esc(a.t)}">${k + 1}</button>`).join('')}</div>
      <p class="tc-step">${s ? `<b>${esc(s.t)}.</b> ${esc(s.held && S.cb.cb400 && st.gg ? s.held : s.d)}` : 'Press play, or step through it.'}</p>
      ${aStep === 7 && st.gg ? `<p class="tc-after">${esc(st.after)}</p>` : ''}
      <div class="tc-ctl"><button class="gbtn icon" data-sprev ${aStep <= 1 ? 'disabled' : ''} aria-label="Previous step">${ICO.prev}</button>
        ${aStep >= 7 ? `<button class="gbtn on" data-reset>↻ Run again</button>` : `<button class="gbtn${playing ? '' : ' on'}" data-auto>${playing ? ICO.pause + ' Pause' : ICO.play + (aStep ? ' Resume' : ' Play')}</button>`}
        <button class="gbtn icon" data-step ${aStep >= 7 ? 'disabled' : ''} aria-label="Next step">${ICO.next}</button>
        <button class="gbtn" data-reset ${aStep ? '' : 'disabled'}>Reset</button></div>
      ${aStep === 7 && st.gg && !S.level4 ? `<button class="gbtn" data-l4>Replay: attacker owns the PMUs</button>` : ''}</div>`;
  }
  cardSc.innerHTML = `<div class="tc-head"><span class="tc-count">${two(tourIx + 1)} / ${two(n)}</span><b class="tc-title">${esc(st.title)}</b>
      <button class="gbtn icon" data-min aria-pressed="${mini}" aria-label="${mini ? 'Expand' : 'Minimise'}">${mini ? '+' : '–'}</button><button class="gbtn" data-x>End</button></div>
    <div class="tdots tc-hide" role="tablist" aria-label="Tour stops">${STOPS.map((x, k) => `<button role="tab" data-stop="${k}" aria-selected="${k === tourIx}" class="${k === tourIx ? 'now' : k < tourIx ? 'done' : ''}" title="${k + 1}. ${esc(x.title)}">${k + 1}</button>`).join('')}</div>
    <div class="tc-body tc-hide"><p>${st.body}</p>${st.note ? `<p class="tc-note">${esc(st.note)}</p>` : ''}</div>
    ${acts ? `<div class="tc-acts tc-hide">${acts}</div>` : ''}${atk ? `<div class="tc-hide">${atk}</div>` : ''}
    <div class="tc-nav tc-hide"><button class="gbtn" data-prev ${tourIx === 0 ? 'disabled' : ''}>${ICO.prev} Back</button><span class="sp"></span><button class="gbtn on" data-next ${tourIx === n - 1 ? 'disabled' : ''}>Next stop ${ICO.next}</button></div>`;
  card.classList.toggle('mini', mini); card.hidden = false;
  if (mode) { sheet.hidden = true; mode = null; } syncNav();
  const on = (q, f) => cardSc.querySelectorAll(q).forEach(b => b.addEventListener('click', f.bind(null, b)));
  on('[data-prev]', () => enterStop(tourIx - 1)); on('[data-next]', () => enterStop(tourIx + 1)); on('[data-stop]', b => enterStop(+b.dataset.stop));
  on('[data-x]', endTour); on('[data-min]', () => { mini = !mini; renderStop(); });
  // an action that happens somewhere else first turns the camera to it, then fires
  on('[data-a]', b => { const [, fn, look] = st.acts[+b.dataset.a]; if (!look) return fn(sim); flyTo(look.p, look.t, 1.3); cardSc.querySelectorAll('[data-a]').forEach(x => x.disabled = true); setTimeout(() => { fn(sim); cardSc.querySelectorAll('[data-a]').forEach(x => x.disabled = false); }, reduce ? 50 : 1350); });
  on('[data-step]', () => { stopAuto(); nextAttack(); });
  on('[data-sprev]', () => gotoAttack(aStep - 1)); on('[data-go]', b => gotoAttack(+b.dataset.go));
  on('[data-auto]', () => { if (autoTimer) { stopAuto(); renderStop(); } else { autoTimer = setInterval(() => { if (aStep >= 7) { stopAuto(); renderStop(); } else nextAttack(); }, 4200); nextAttack(); } });
  on('[data-reset]', () => { stopAuto(); aStep = 0; sim.attack.reset(); flyTo(st.cam.p, st.cam.t); renderStop(); });
  on('[data-l4]', () => { stopAuto(); aStep = 0; sim.attack.reset(); S.level4 = true; autoTimer = setInterval(() => { if (aStep >= 7) { stopAuto(); renderStop(); } else nextAttack(); }, 3800); nextAttack(); });
}
function stopAuto() { clearInterval(autoTimer); autoTimer = null; }
// jump to any attack step: replay from the start up to it (steps build on each other)
function gotoAttack(k) { stopAuto(); k = Math.max(0, Math.min(7, k)); const lvl = S.level4; aStep = 0; sim.attack.reset(); S.level4 = lvl; while (aStep < k - 1) { aStep++; sim.attack.step(aStep); } if (k) nextAttack(); else { flyTo(STOPS[tourIx].cam.p, STOPS[tourIx].cam.t); renderStop(); } }
function nextAttack() {
  if (aStep >= 7) return; aStep++; mimicOn = true; sim.attack.step(aStep);
  const c = ACAM[ATTACK[aStep - 1].cam]; flyTo(c[0], c[1], 1.6); renderStop(); drawHud();
}
function endTour() { tourIx = -1; stopAuto(); sim.attack.reset(); sim.demo.xray(false); highlight([]); card.hidden = true; document.body.classList.remove('dock-tr'); closeSheet(); }

// ---------- HUD: dispatcher screen and GridGuard checks ----------
const hud = $('#hud');
function drawHud() {
  const F = S.F, shownB = S.tamper ? 0 : F.B, cpct = Math.round(F.C / sim.RATING.C * 100);
  const showAny = mimicOn || S.attackStep > 0;
  hud.hidden = !showAny; if (!showAny) return;
  const row = (n, v, cls = '', extra = '') => `<div class="hr ${cls}"><span>${n}</span><b>${v}</b>${extra}</div>`;
  let h = `<div class="hh">Dispatcher screen</div>`;
  h += row('Line B · Vulcănești', `${shownB} MW`, S.tamper ? 'bad' : '', S.tamper ? `<small>actually ${F.B} MW</small>` : '');
  h += row('Line C · MGRES', `${Math.abs(F.C)} MW ${F.C < 0 ? 'out' : 'in'}`, cpct > 100 ? 'bad' : cpct > 80 ? 'warn' : '', `<small>${Math.abs(cpct)}% of its 210 MW limit</small>`);
  h += row('To the city', F.T ? `${F.T} MW` : 'no supply', F.T ? '' : 'bad');
  h += `<div class="hr"><span>Breakers</span><b class="cbs"><i class="${S.cb.cb400 ? 'c' : 'o'}"></i>B <i class="${S.cb.lineC ? 'c' : 'o'}"></i>C</b></div>`;
  if (S.gg) {
    h += `<div class="hh gg">GridGuard${S.checks ? '' : ' · watching'}</div>`;
    if (S.checks) h += S.checks.map((c, k) => `<div class="ck ${c.shown ? (c.ok ? 'ok' : 'no') : ''}"><span>${k + 1}</span><div><b>${esc(c.n)}</b>${c.shown ? `<small>${esc(c.d)}</small>` : ''}</div></div>`).join('');
  }
  hud.innerHTML = `<div class="sc">${h}</div>`;
}
S.onChange = () => { drawHud(); schem.redraw(); };
let toastT = null;
S.toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3800); };

// ---------- header buttons ----------
function setGG(on) { sim.setGG(on); const b = $('#bGG'); b.setAttribute('aria-checked', on); b.classList.toggle('on', on); b.querySelector('.swstate').textContent = on ? 'ON' : 'OFF'; drawHud(); if (EMBED && on !== lastSentGG) { lastSentGG = on; parent.postMessage({ type: 'gx-gg', on }, location.origin); } }
$('#bGG').addEventListener('click', () => { setGG(!S.gg); S.toast(S.gg ? 'GridGuard on: cabinet, own CT core and PMU, own fiber, far-end link, breaker relay' : 'GridGuard off'); if (S.gg && tourIx < 0) setLayer('cut', true); });
$('#bTour').addEventListener('click', () => { exitSchem(false); mini = false; enterStop(tourIx >= 0 ? tourIx : 0); });
$('#bViews').addEventListener('click', () => {
  exitSchem(false);
  openSheet(`<div class="row"><h2>Views</h2><button class="close" data-close>Close</button></div><div class="views">${VIEWS.map(v => `<button data-v="${v.id}">${v.name}<small>${v.sub}</small></button>`).join('')}</div>`, 'views');
  sheet.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => { const v = VIEWS.find(x => x.id === b.dataset.v); flyTo(v.p, v.t); if (mobile) closeSheet(); }));
});
$('#bLayers').addEventListener('click', () => { exitSchem(false); layersSheet(); });
// ---------- glossary: what the Known / Researched / Assumed tags mean, then key terms in plain words ----------
function glossarySheet() {
  exitSchem(false);
  const legend = Object.entries(LEGEND).map(([k, txt]) => `<div><span class="chip ${TAGS[k].cls}"><i></i>${TAGS[k].name}</span><span>${esc(txt)}</span></div>`).join('');
  openSheet(`<div class="row"><h2>Glossary</h2><button class="close" data-close>Close</button></div>
    <h3>How sure are we?</h3><p class="dims">Every part's card carries one of these tags.</p><div class="gl-legend">${legend}</div>
    <h3>Terms</h3><input class="gl-find" type="search" placeholder="Filter terms" aria-label="Filter terms">
    <div class="gl"><dl>${GLOSSARY.map(([t, d]) => `<div data-t="${esc((t + ' ' + d).toLowerCase())}"><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl><p class="none" hidden>No term matches.</p></div>`, 'gloss');
  const rows = [...sheet.querySelectorAll('.gl dl > div')], none = sheet.querySelector('.gl .none');
  sheet.querySelector('.gl-find').addEventListener('input', e => { const q = e.target.value.trim().toLowerCase(); let n = 0; rows.forEach(r => { const ok = !q || r.dataset.t.includes(q); r.hidden = !ok; n += ok; }); none.hidden = n > 0; });
}
$('#bGloss').addEventListener('click', glossarySheet);
// ---------- schematic: top view as a circuit board ----------
let schemBack = null;
const sw = (c, w = 34) => `<i style="background:${c};height:${w > 30 ? 8 : 5}px"></i>`;
const sym = d => `<svg width="34" height="20" viewBox="0 0 34 20" fill="none" stroke="currentColor" stroke-width="2">${d}</svg>`;
const SCHEM_LEGEND = `<div class="lg">${sw('#f08a56')}<span>400 kV (line B, transformer bank)</span>${sw('#f2c14e')}<span>330 kV (busbars, lines C, D, E)</span>${sw('#eadf9c')}<span>110 kV (yard and feeders)</span>${sw('#c9d1d4')}<span>10 kV (city cables)</span>${sw('#3e6b48')}<span>Dead: no power</span>${sw('#5fd8e8')}<span>Control cables to the control building</span>
  ${sym('<rect x="11" y="4" width="12" height="12" fill="currentColor"/>')}<span>Breaker: filled = closed, hollow = open</span>
  ${sym('<path d="M2 10h9M23 10h9M11 10l10-6M23 5v10"/>')}<span>Disconnector</span>
  ${sym('<circle cx="13" cy="10" r="7"/><circle cx="21" cy="10" r="7"/>')}<span>Transformer</span>
  ${sym('<rect x="12" y="5" width="10" height="10"/><path d="M12 5l10 10M22 5L12 15"/>')}<span>Pylon (line tower)</span></div>`;
const gsym = d => `<svg width="34" height="20" viewBox="0 0 34 20" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".7">${d}</svg>`;
const SIMPLE_LEGEND = `<div class="lg">${sw('#2e9d63')}<span>Power flowing (arrow = direction)</span>${sw('#b3bac2')}<span>No power</span>
  ${gsym('<path d="M2 10h30" stroke-dasharray="4 3"/>')}<span>Control: the control building watches and switches</span>
  ${gsym('<rect x="3" y="4" width="28" height="12" rx="6"/>')}<span>A line to another substation</span>
  ${gsym('<rect x="5" y="3" width="24" height="14" rx="3"/>')}<span>Equipment that does one job</span>
  ${gsym('<rect x="3" y="7" width="28" height="6" rx="2"/>')}<span>Busbar: where lines join</span>
  ${gsym('<rect x="5" y="2" width="24" height="16" rx="2"/><path d="M9 6h4M15 6h4M21 6h4M9 11h4M15 11h4M21 11h4"/>')}<span>Consumers: the city</span></div>`;
const schemHtml = () => `<div class="row"><h2>Schematic</h2><button class="close" data-close>Close</button></div>
  <div class="row"><button data-exit>Back to 3D</button><button data-simple aria-pressed="${schem.simple}"${schem.simple ? ' class="act"' : ''}>Oversimplify</button></div>
  <p>${schem.simple ? 'The same station as a flowchart: one box per job, lines show where the power goes. Tap a box for details.' : 'The station from above as a circuit board. Each symbol sits where the part is in the 3D model, and the traces show how they connect. Drag to pan, scroll or pinch to zoom, tap a symbol for details.'}</p>
  ${schem.simple ? SIMPLE_LEGEND : SCHEM_LEGEND}`;
function schemSheet() {
  openSheet(schemHtml(), 'schem');
  sheet.querySelector('[data-exit]').addEventListener('click', () => exitSchem(true));
  sheet.querySelector('[data-simple]').addEventListener('click', () => { schem.setSimple(!schem.simple); schemSheet(); });
}
function enterSchem() {
  if (schem.on) return;
  schemBack = [camera.position.clone(), controls.target.clone()];
  // fit the whole board, centred in the screen area the header and the sheet leave free (measured, so it works on phones too)
  schemSheet();
  const hb = $('header').getBoundingClientRect().bottom + 8, sr = sheet.getBoundingClientRect(), panel = sr.left > innerWidth / 2;
  const fx0 = 0, fx1 = panel ? sr.left - 8 : innerWidth, fy0 = hb, fy1 = panel ? innerHeight : sr.top - 8;
  const [bx, bz] = schem.center, [bw, bd] = schem.size, t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 2;
  const fw = (fx1 - fx0) / innerWidth, fh = (fy1 - fy0) / innerHeight;
  const d = 1.04 * Math.max(bd / (t * fh), bw / (t * camera.aspect * fw)), vw = d * t * camera.aspect, vh = d * t;
  const cx = bx + (.5 - (fx0 + fx1) / 2 / innerWidth) * vw, cz = bz + (.5 - (fy0 + fy1) / 2 / innerHeight) * vh;
  flyTo([cx, schem.y + d, cz + .01], [cx, 0, cz], 1.3);
  schem.show(reduce ? 0 : 1.1);
  Object.assign(controls, { enableRotate: false, minDistance: schem.y + 20, maxDistance: Math.max(1100, schem.y + d + 50) }); controls.mouseButtons.LEFT = THREE.MOUSE.PAN; controls.touches.ONE = THREE.TOUCH.PAN;
  labelsEl.style.visibility = 'hidden';
  syncNav();
}
function exitSchem(flyBack) {
  if (!schem.on) return;
  schem.hide();
  Object.assign(controls, { enableRotate: true, minDistance: 4, maxDistance: 1100 }); controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE; controls.touches.ONE = THREE.TOUCH.ROTATE;
  labelsEl.style.visibility = '';
  if (mode === 'schem') closeSheet();
  if (flyBack && schemBack) flyTo(schemBack[0].toArray(), schemBack[1].toArray(), 1.3);
  syncNav();
}
$('#bSchem').addEventListener('click', () => schem.on ? exitSchem(true) : enterSchem());
setTimeout(() => { $('#hint').style.opacity = 0; }, 7000);

// ---------- never cover the subject: shift the 3D view into the free part of the screen ----------
// The orbit target stays at the centre of whatever the header, the tour card and the side/bottom panel leave free.
const vo = { x: 0, y: 0 };
function viewOffset(dt) {
  let x = 0, y = 0; const W = innerWidth, H = innerHeight, hb = $('header').getBoundingClientRect().bottom;
  if (!schem.on) {
    y -= hb / 2;
    const el = !card.hidden ? card : !sheet.hidden ? sheet : null;
    if (el) { const r = el.getBoundingClientRect();
      if (r.width < W * .6) x += (r.left + r.width / 2 < W / 2 ? -1 : 1) * (r.width + 12) / 2;
      else y += (r.top + r.height / 2 < H / 2 ? -1 : 1) * (r.height + 8) / 2; }
  }
  const k = 1 - Math.exp(-dt * 5); vo.x += (x - vo.x) * k; vo.y += (y - vo.y) * k;
  if (Math.abs(vo.x) < .5 && Math.abs(vo.y) < .5 && camera.view === null) return;
  camera.setViewOffset(W, H, vo.x, vo.y, W, H);
}

// ---------- embedded in the GridGuard website (?embed=1): theme and GridGuard follow the site, "Map" goes back ----------
// The site and this page share an origin (the explorer is served from the site's /explorer/ folder); messages from anywhere else are ignored.
function applyTheme(t) { if (t === 'dark' || t === 'light') document.documentElement.dataset.theme = t; }
if (EMBED) {
  $('#bMap').addEventListener('click', () => parent.postMessage({ type: 'gx-close' }, location.origin));
  addEventListener('message', e => { if (e.origin !== location.origin || !e.data || e.data.type !== 'gx') return; applyTheme(e.data.theme); if (typeof e.data.gg === 'boolean' && e.data.gg !== S.gg) { lastSentGG = e.data.gg; setGG(e.data.gg); } });
}
applyTheme(Q.get('theme'));
if (Q.get('gg') === '1') { lastSentGG = true; setGG(true); }
// phone warning, once per session
if (mobile) { let seen = false; try { seen = sessionStorage.getItem('gx-warned') === '1'; } catch {}
  if (!seen) { const w = $('#warn'); w.hidden = false; w.querySelector('[data-ok]').focus(); w.querySelector('[data-ok]').addEventListener('click', () => { w.hidden = true; try { sessionStorage.setItem('gx-warned', '1'); } catch {} }); } }

// ---------- loop ----------
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const stats = $('#stats'); let frames = 0, last = performance.now(), prev = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - prev) / 1000); prev = now;
  if (tween) { const k = Math.min((now - tween.s) / tween.d, 1), e = ease(k), T = tween;
    controls.target.lerpVectors(T.t0, T.t1, e); _sp.set(T.s0.radius + (T.s1.radius - T.s0.radius) * e, T.s0.phi + (T.s1.phi - T.s0.phi) * e, T.s0.theta + T.dth * e);
    camera.position.setFromSpherical(_sp).add(controls.target); if (k >= 1) tween = null; }
  viewOffset(dt);
  controls.update();
  if (camera.position.y < 1.2) camera.position.y = 1.2;
  // near plane follows the zoom: with a fixed 0.5 m near plane, far views ran out of depth precision and the yard
  // gravel (3 cm above the ground) flickered with the ground. Depth precision scales with the near distance.
  // Also capped by eye height: at ground level a large near plane clips the ground in front and shows the sky below it.
  { const n = THREE.MathUtils.clamp(Math.min(camera.position.distanceTo(controls.target) * .01, camera.position.y * .4), .3, 8); if (Math.abs(n - camera.near) > .05) { camera.near = n; camera.updateProjectionMatrix(); } }
  sim.update(dt); schem.update(dt);
  hlPool.forEach(h => { if (h.visible) h.material.opacity = .55 + .45 * Math.sin(now / 260); });
  renderer.render(scene, camera);
  drawLabels();
  frames++;
  if (now - last > 1000) { const i = renderer.info.render; stats.textContent = `${frames} fps · ${i.calls} draws · ${(i.triangles / 1000).toFixed(0)}k tris`; frames = 0; last = now; }
  requestAnimationFrame(frame);
}
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); labels.forEach(l => l.el._w = 0); });
$('#loading').remove();
drawHud();
requestAnimationFrame(frame);
window.__gx = { enterSchem, exitSchem, schem, flyTo, VIEWS, camera, controls, renderer, scene, world, sim, ready: true, stage: STAGE, enterStop, nextAttack, setGG, setLayer, STOPS,
  setView: id => { const v = VIEWS.find(x => x.id === id); camera.position.set(...v.p); controls.target.set(...v.t); controls.update(); },
  setStopNow: i => { enterStop(i); const st = STOPS[i]; tween = null; camera.position.set(...st.cam.p); controls.target.set(...st.cam.t); controls.update(); },
  ff: sec => { for (let t = 0; t < sec; t += .05) sim.update(.05); },
  camNow: () => { if (tween) { controls.target.copy(tween.t1); camera.position.setFromSpherical(tween.s1).add(tween.t1); tween = null; controls.update(); } } };
