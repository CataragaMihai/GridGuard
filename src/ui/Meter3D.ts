// A smart meter built procedurally in three.js (no model file): housing, smoked cover, faceplate with LCD,
// optical port, LED, terminal block, and the board inside (metering ADC, MCU, key storage, PLC modem).
// It explodes along Z to show the parts, and the part under attack glows.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type Hot = '' | 'port' | 'key' | 'plc';
export interface MeterCtl {
  setExploded(v: boolean): void;
  setHot(h: Hot): void;
  setOwned(v: boolean): void;
  setLabel(n: number): void;
  dispose(): void;
}

const plastic = (c: number, rough = 0.55) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: 0 });

function textCanvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { cv, tex };
}

export function createMeter(canvas: HTMLCanvasElement): MeterCtl {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(6.2, 2.2, 5.4); // three-quarter view, so parts separating along Z stay readable

  scene.add(new THREE.HemisphereLight(0xf4f6ff, 0x30333a, 1.25));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(3, 5, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 6;
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fd8ff, 0.8);
  rim.position.set(-4, 2, -4);
  scene.add(rim);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.28 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.75;
  ground.receiveShadow = true;
  scene.add(ground);

  const root = new THREE.Group();
  scene.add(root);
  const add = (g: THREE.Object3D, m: THREE.Mesh) => { m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };

  // ---- back shell + terminal block
  const gBack = new THREE.Group();
  add(gBack, new THREE.Mesh(new RoundedBoxGeometry(1.72, 2.3, 0.6, 4, 0.09), plastic(0xd3d6d0)));
  const term = add(gBack, new THREE.Mesh(new RoundedBoxGeometry(1.72, 0.5, 0.66, 3, 0.05), plastic(0x2b2e33, 0.7)));
  term.position.set(0, -1.38, 0.03);
  const brass = new THREE.MeshStandardMaterial({ color: 0xc9a34a, metalness: 0.9, roughness: 0.3 });
  for (let i = 0; i < 4; i++) {
    const sc = add(gBack, new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 20), brass));
    sc.rotation.x = Math.PI / 2;
    sc.position.set(-0.6 + i * 0.4, -1.38, 0.37);
  }
  root.add(gBack);

  // ---- board inside: a readable, non-overlapping layout. Board coords: x ∈ [-0.73, 0.73], y ∈ [-0.9, 0.9].
  const gPcb = new THREE.Group();
  const BW = 1.46, BH = 1.8, TW = 1024, TH = 1262;
  const tx = (x: number) => ((x + BW / 2) / BW) * TW, ty = (y: number) => ((BH / 2 - y) / BH) * TH;
  const parts = {
    mcu: { x: 0.02, y: 0.2, w: 0.42, h: 0.42 },
    adc: { x: -0.4, y: 0.6, w: 0.3, h: 0.26 },
    key: { x: -0.12, y: -0.36, w: 0.26, h: 0.2 },
    plc: { x: 0.4, y: -0.12, w: 0.36, h: 0.28 },
    opto: { x: -0.46, y: -0.02, w: 0.16, h: 0.12 },
    xtal: { x: 0.42, y: 0.56, w: 0.2, h: 0.09 },
  };
  // the board itself: solder mask, copper traces, vias and white silkscreen
  const board = textCanvas(TW, TH, (g) => {
    g.fillStyle = '#0f5a3a'; g.fillRect(0, 0, TW, TH);
    g.strokeStyle = 'rgba(126, 214, 150, 0.55)'; g.lineWidth = 7; g.lineCap = 'round'; g.lineJoin = 'round';
    const route = (pts: [number, number][]) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(tx(x), ty(y)) : g.moveTo(tx(x), ty(y)))); g.stroke(); };
    route([[-0.4, 0.47], [-0.4, 0.3], [-0.19, 0.3]]); route([[-0.25, 0.6], [-0.1, 0.6], [-0.1, 0.41]]);
    route([[0.23, 0.2], [0.4, 0.2], [0.4, 0.02]]); route([[0.23, 0.08], [0.3, 0.08], [0.3, -0.02]]);
    route([[-0.12, -0.26], [-0.12, -0.01]]); route([[-0.38, -0.02], [-0.19, -0.02], [-0.19, 0.05]]);
    route([[0.42, -0.26], [0.42, -0.42]]); route([[0.42, 0.51], [0.42, 0.42], [0.23, 0.36]]);
    route([[0.0, 0.41], [0.0, 0.72]]); route([[-0.55, 0.6], [-0.62, 0.6], [-0.62, -0.62], [-0.3, -0.62]]);
    g.lineWidth = 14; route([[-0.45, -0.78], [0.45, -0.78]]);
    g.fillStyle = '#c9a85a';
    [[-0.19, 0.3], [-0.1, 0.6], [0.4, 0.2], [0.3, 0.08], [-0.12, -0.01], [0.42, 0.42], [-0.62, -0.62], [0.0, 0.72]].forEach(([x, y]) => { g.beginPath(); g.arc(tx(x), ty(y), 9, 0, Math.PI * 2); g.fill(); });
    // mounting holes
    g.fillStyle = '#d9c07a';
    [[-0.65, 0.82], [0.65, 0.82], [-0.65, -0.82], [0.65, -0.82]].forEach(([x, y]) => { g.beginPath(); g.arc(tx(x), ty(y), 22, 0, Math.PI * 2); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(tx(x), ty(y), 11, 0, Math.PI * 2); g.fill(); g.fillStyle = '#d9c07a'; });
    // silkscreen: outlines + reference designators, placed beside (never under) the parts
    g.strokeStyle = '#f2f4ee'; g.fillStyle = '#f2f4ee'; g.lineWidth = 3; g.font = '700 30px JetBrains Mono, monospace'; g.textBaseline = 'middle';
    const silk = (p: { x: number; y: number; w: number; h: number }, ref: string, dx: number, dy: number) => {
      g.strokeRect(tx(p.x - p.w / 2) - 8, ty(p.y + p.h / 2) - 8, (p.w / BW) * TW + 16, (p.h / BH) * TH + 16);
      g.fillText(ref, tx(p.x + dx), ty(p.y + dy));
    };
    silk(parts.mcu, 'U1', -0.2, 0.29); silk(parts.adc, 'U4', -0.12, 0.2); silk(parts.key, 'U2', 0.17, 0.0);
    silk(parts.plc, 'U3', -0.06, 0.21); silk(parts.opto, 'OPTO', -0.03, 0.13); silk(parts.xtal, 'X1', -0.04, 0.11);
    g.fillText('T1', tx(0.24), ty(-0.5)); g.fillText('J1', tx(-0.2), ty(0.82)); g.fillText('SHUNT', tx(-0.12), ty(-0.68));
    g.font = '700 26px JetBrains Mono, monospace'; g.fillText('GG-SM-01  REV B', tx(0.06), ty(-0.88) - 4);
  });
  const pcb = add(gPcb, new THREE.Mesh(new THREE.BoxGeometry(BW, BH, 0.04), [
    plastic(0x0f5a3a), plastic(0x0f5a3a), plastic(0x0f5a3a), plastic(0x0f5a3a),
    new THREE.MeshStandardMaterial({ map: board.tex, roughness: 0.55 }), plastic(0x0f5a3a),
  ]));
  pcb.position.z = 0;
  // a chip with its marking printed on top
  const chip = (p: { x: number; y: number; w: number; h: number }, lines: string[], depth = 0.06) => {
    const mark = textCanvas(256, Math.round(256 * (p.h / p.w)), (g) => {
      g.fillStyle = '#16171a'; g.fillRect(0, 0, 256, 512);
      g.fillStyle = '#cfd3d6'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const H = Math.round(256 * (p.h / p.w)), n = lines.length;
      lines.forEach((l, i) => { g.font = `${i === 0 ? 700 : 500} ${i === 0 ? 40 : 26}px JetBrains Mono, monospace`; g.fillText(l, 128, (H / (n + 1)) * (i + 1)); });
      g.fillStyle = '#8a8f94'; g.beginPath(); g.arc(18, 18, 7, 0, Math.PI * 2); g.fill(); // pin-1 dot
    });
    const top = new THREE.MeshStandardMaterial({ map: mark.tex, roughness: 0.4, emissive: 0x000000 });
    const side = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.45, emissive: 0x000000 });
    const m = add(gPcb, new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, depth), [side, side, side, side, top, side]));
    m.position.set(p.x, p.y, 0.02 + depth / 2);
    return m;
  };
  const cMcu = chip(parts.mcu, ['MCU', 'ARM M4', '32-bit']);
  const cAdc = chip(parts.adc, ['AFE', 'METERING']);
  const cKey = chip(parts.key, ['KEY', 'SECURE', 'STORE'], 0.05);
  const cPlc = chip(parts.plc, ['PLC', 'MODEM', 'G3-PLC']);
  // QFP pins around the MCU
  const pinMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 0.9, roughness: 0.3 });
  const pins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.018, 0.04, 0.012), pinMat, 40);
  const tmp = new THREE.Object3D();
  for (let i = 0; i < 10; i++) {
    const o = -0.17 + i * 0.038, e = parts.mcu.w / 2 + 0.02;
    [[parts.mcu.x + o, parts.mcu.y + e, 0], [parts.mcu.x + o, parts.mcu.y - e, 0], [parts.mcu.x + e, parts.mcu.y + o, Math.PI / 2], [parts.mcu.x - e, parts.mcu.y + o, Math.PI / 2]]
      .forEach(([x, y, r], j) => { tmp.position.set(x, y, 0.028); tmp.rotation.set(0, 0, r); tmp.updateMatrix(); pins.setMatrixAt(i * 4 + j, tmp.matrix); });
  }
  gPcb.add(pins);
  // crystal, optical sensor (sits right behind the front port), PLC coupling transformer, shunt, capacitors, SMD parts, header
  const metal = new THREE.MeshStandardMaterial({ color: 0xbfc4c8, metalness: 0.95, roughness: 0.25 });
  const xtal = add(gPcb, new THREE.Mesh(new RoundedBoxGeometry(parts.xtal.w, parts.xtal.h, 0.06, 2, 0.03), metal));
  xtal.position.set(parts.xtal.x, parts.xtal.y, 0.05);
  const optoMat = new THREE.MeshStandardMaterial({ color: 0x1b2a40, roughness: 0.3, emissive: 0x000000 });
  for (const dx of [-0.035, 0.035]) {
    const d = add(gPcb, new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 16), optoMat));
    d.rotation.x = Math.PI / 2; d.position.set(parts.opto.x + dx, parts.opto.y, 0.06);
  }
  const copper = new THREE.MeshStandardMaterial({ color: 0xb8733a, metalness: 0.85, roughness: 0.35, emissive: 0x000000 });
  const ferrite = add(gPcb, new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.04, 12, 28), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.8 })));
  ferrite.position.set(0.42, -0.52, 0.06);
  const coil = add(gPcb, new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.048, 8, 28, Math.PI * 1.4), copper));
  coil.position.copy(ferrite.position); coil.rotation.z = 0.4;
  const shunt = add(gPcb, new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.06), copper.clone()));
  shunt.position.set(0, -0.78, 0.05);
  const cap = new THREE.MeshStandardMaterial({ color: 0x24324a, roughness: 0.4 });
  for (const [x, y] of [[0.16, 0.66], [0.62, 0.3], [-0.6, 0.25]]) {
    const c = add(gPcb, new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 18), cap));
    c.rotation.x = Math.PI / 2; c.position.set(x, y, 0.1);
  }
  const smd = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.025, 0.02), new THREE.MeshStandardMaterial({ color: 0x3a2f28, roughness: 0.6 }), 14);
  [[-0.2, 0.46], [-0.13, 0.46], [0.27, 0.42], [0.27, 0.35], [-0.32, 0.12], [-0.32, 0.05], [0.2, -0.02], [0.2, -0.08],
    [-0.12, -0.52], [-0.05, -0.52], [0.62, -0.08], [0.62, -0.15], [-0.6, -0.3], [-0.6, -0.37]].forEach(([x, y], i) => {
    tmp.position.set(x, y, 0.03); tmp.rotation.set(0, 0, 0); tmp.updateMatrix(); smd.setMatrixAt(i, tmp.matrix);
  });
  gPcb.add(smd);
  const header = add(gPcb, new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.08), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 })));
  header.position.set(0, 0.78, 0.06);
  const hp = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 0.012, 0.12), new THREE.MeshStandardMaterial({ color: 0xd8b55a, metalness: 0.9, roughness: 0.3 }), 6);
  for (let i = 0; i < 6; i++) { tmp.position.set(-0.125 + i * 0.05, 0.78, 0.1); tmp.rotation.set(0, 0, 0); tmp.updateMatrix(); hp.setMatrixAt(i, tmp.matrix); }
  gPcb.add(hp);
  const labels: THREE.Sprite[] = [];
  root.add(gPcb);

  // ---- faceplate, LCD, optical port, LED, buttons
  const gFace = new THREE.Group();
  // faceplate print: kept in the right-hand column, clear of the optical port (lower left) and the LED (lower right)
  const face = textCanvas(512, 560, (g) => {
    g.fillStyle = '#e4e6e1'; g.fillRect(0, 0, 512, 560);
    g.fillStyle = '#2f3237'; g.font = '700 28px Geologica, sans-serif'; g.fillText('SMART METER', 190, 312);
    g.font = '500 17px JetBrains Mono, monospace'; g.fillStyle = '#4a4e55';
    g.fillText('DLMS/COSEM · PLC', 190, 342);
    g.fillText('230 V  5(80) A', 190, 366);
    g.fillText('50 Hz · cl. 1', 190, 390);
    g.fillText('1000 imp/kWh', 190, 414);
    for (let i = 0; i < 34; i++) { g.fillStyle = i % 3 ? '#2f3237' : '#e4e6e1'; g.fillRect(190 + i * 5, 456, (i * 7) % 3 + 1, 38); }
  });
  const faceMesh = add(gFace, new THREE.Mesh(new THREE.PlaneGeometry(1.56, 1.72), new THREE.MeshStandardMaterial({ map: face.tex, roughness: 0.7 })));
  faceMesh.position.set(0, 0.2, 0);
  const serial = textCanvas(256, 48, () => {});
  const serialMesh = add(gFace, new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.11), new THREE.MeshBasicMaterial({ map: serial.tex, transparent: true })));
  serialMesh.position.set(0.32, -0.62, 0.002);
  const lcd = textCanvas(512, 180, () => {});
  const lcdMesh = add(gFace, new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.38, 0.04), [
    plastic(0x2b2e33), plastic(0x2b2e33), plastic(0x2b2e33), plastic(0x2b2e33),
    new THREE.MeshStandardMaterial({ map: lcd.tex, roughness: 0.25, emissive: 0x223322, emissiveIntensity: 0.25 }), plastic(0x2b2e33),
  ]));
  lcdMesh.position.set(0, 0.68, 0.03);
  const portMat = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.3, emissive: 0x000000 });
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.9, roughness: 0.25, emissive: 0x000000 });
  const port = add(gFace, new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 32), portMat));
  port.rotation.x = Math.PI / 2;
  port.position.set(-0.46, -0.22, 0.03);
  const ring = add(gFace, new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 12, 40), ringMat));
  ring.position.set(-0.46, -0.22, 0.04);
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x2cd67a, emissive: 0x2cd67a, emissiveIntensity: 1.2 });
  const led = add(gFace, new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), ledMat));
  led.position.set(0.45, -0.2, 0.04);
  for (const x of [-0.12, 0.12]) {
    const b = add(gFace, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 20), plastic(0x3b6fd1, 0.4)));
    b.rotation.x = Math.PI / 2;
    b.position.set(x, 0.32, 0.03);
  }
  root.add(gFace);

  // ---- smoked front cover
  const gCover = new THREE.Group();
  add(gCover, new THREE.Mesh(new RoundedBoxGeometry(1.66, 1.86, 0.16, 4, 0.06),
    new THREE.MeshPhysicalMaterial({ color: 0xa9b2b6, roughness: 0.12, transmission: 0.0, transparent: true, opacity: 0.32, clearcoat: 1 })));
  gCover.children[0].castShadow = false;
  root.add(gCover);

  // assembled vs exploded Z positions for each group
  const Z = { back: [-0.02, -1.1], pcb: [0.02, 0.25], face: [0.31, 1.3], cover: [0.42, 2.3] };
  const Y = { cover: [0.2, 0.32] };
  let exploded = 0, target = 0, hot: Hot = '', owned = false, meterN = 7;

  const drawLcd = () => {
    const g = lcd.cv.getContext('2d')!;
    g.fillStyle = owned ? '#c9d7a8' : '#b9d7a2'; g.fillRect(0, 0, 512, 180);
    g.fillStyle = owned ? '#b3261e' : '#1d2a18';
    g.font = '700 104px JetBrains Mono, monospace'; g.textBaseline = 'middle';
    g.fillText(owned ? '0000.1' : '4823.6', 26, 96);
    g.font = '700 34px JetBrains Mono, monospace'; g.fillText('kWh', 420, 128);
    lcd.tex.needsUpdate = true;
  };
  const drawSerial = () => {
    const g = serial.cv.getContext('2d')!;
    g.clearRect(0, 0, 256, 48);
    g.fillStyle = '#2f3237'; g.font = '700 26px JetBrains Mono, monospace'; g.textBaseline = 'middle';
    g.fillText(`MD-2024-${String(meterN).padStart(4, '0')}`, 6, 25);
    serial.tex.needsUpdate = true;
  };
  drawLcd(); drawSerial();

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 5;
  controls.maxDistance = 12;
  controls.target.set(0, -0.1, 0.45);
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.7;
  controls.addEventListener('start', () => { controls.autoRotate = false; });

  const resize = () => {
    const r = canvas.parentElement!.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / Math.max(1, r.height);
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas.parentElement!);
  resize();

  const red = new THREE.Color(0xff3b30), black = new THREE.Color(0x000000);
  const glow = (m: THREE.Material, on: boolean, k: number) => {
    const s = m as THREE.MeshStandardMaterial;
    s.emissive.copy(on ? red : black);
    s.emissiveIntensity = on ? 0.6 + 0.9 * k : 0;
  };
  let raf = 0;
  const clock = new THREE.Clock();
  const loop = () => {
    const t = clock.getElapsedTime();
    exploded += (target - exploded) * 0.08;
    const e = exploded;
    gBack.position.z = Z.back[0] + (Z.back[1] - Z.back[0]) * e;
    gPcb.position.z = Z.pcb[0] + (Z.pcb[1] - Z.pcb[0]) * e;
    gFace.position.z = Z.face[0] + (Z.face[1] - Z.face[0]) * e;
    gFace.position.x = -0.95 * e; // slide the front parts aside so the board stays visible
    gCover.position.x = -1.5 * e;
    gCover.position.z = Z.cover[0] + (Z.cover[1] - Z.cover[0]) * e;
    gCover.position.y = Y.cover[0] + (Y.cover[1] - Y.cover[0]) * e;
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    glow(portMat, hot === 'port', pulse); glow(ringMat, hot === 'port', pulse);
    (cKey.material as THREE.Material[]).forEach((m) => glow(m, hot === 'key', pulse));
    (cPlc.material as THREE.Material[]).forEach((m) => glow(m, hot === 'plc', pulse)); glow(coil.material as THREE.Material, hot === 'plc', pulse);
    glow(optoMat, hot === 'port', pulse);
    ledMat.color.set(owned ? 0xff3b30 : 0x2cd67a);
    ledMat.emissive.set(owned ? 0xff3b30 : 0x2cd67a);
    ledMat.emissiveIntensity = owned ? 0.6 + 1.2 * pulse : 1.2;
    controls.update();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  void cMcu; void cAdc;

  return {
    setExploded(v) { target = v ? 1 : 0; },
    setHot(h) { hot = h; },
    setOwned(v) { if (v !== owned) { owned = v; drawLcd(); } },
    setLabel(n) { if (n !== meterN) { meterN = n; drawSerial(); } },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
      });
      renderer.dispose();
    },
  };
}
