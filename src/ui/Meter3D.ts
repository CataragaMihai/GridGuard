// The pilot meter of Moldova's UNDP/Italy smart-metering project, built procedurally in three.js (no model file):
// ADDAX AD11A.1-14-1, single-phase, direct connected, 5(80) A, "Made in Moldova".
// Exterior = ADD GRUP datasheet (127.5 x 213.5 x 62 mm, DIN 43857 terminal block, 105 mm fixing slots, light-tone
// polycarbonate) and photos of the installed meters (faceplate positions measured from the product photo).
// Interior = what the datasheet says is inside (shunt in the phase, current transformer in the neutral, 80 A relay,
// Hall sensor, battery, PLC modem, AES-GCM keys, two cover switches, RS-485 mini-USB). The board LAYOUT is not published,
// so the arrangement of parts on the PCB is representative, not a copy of the real board.
// The meter explodes along Z to show the layers, and the part under attack glows.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ART } from './meterArt.ts';

export type Hot = '' | 'port' | 'key' | 'plc';
export const PART_IDS = ['plate', 'port', 'lcd', 'button', 'terminals', 'rs485', 'relay', 'shunt', 'ct', 'battery', 'mcu', 'afe', 'key', 'plc', 'hall', 'board'] as const;
export type PartId = (typeof PART_IDS)[number];
/** a camera pose: where it stands and what it looks at, in scene units */
export interface Pose { p: [number, number, number]; q: [number, number, number] }
export interface MeterCtl {
  setExploded(v: boolean): void;
  setHot(h: Hot): void;
  setOwned(v: boolean): void;
  setLabel(n: number): void;
  /** fly the camera to a part (see PART_IDS); returns true when the part is inside and the model had to be exploded */
  focus(id: PartId): boolean;
  resetView(ms?: number): void;
  /** back to the starting state: first camera angle and zoom, slow auto-rotate, case closed, nothing picked (no memory of earlier orbiting) */
  home(): void;
  /** compile every shader and upload every texture now, while nothing is moving, so the first real frame is cheap */
  warm(size?: { w: number; h: number }): Promise<void>;
  /** start a session at once: the camera at `pose` (or the overview) with the case closed or open */
  begin(pose: Pose | null, exploded: boolean): void;
  /** the camera's current pose, so the extended view can begin exactly where the card's camera is */
  getPose(): Pose;
  moveTo(pose: Pose, ms?: number): void;
  zoom(factor: number): void;
  /** stop or restart rendering (the side card sleeps while the extended view is open) */
  setActive(v: boolean): void;
  dispose(): void;
}

// ---------- helpers (everything below is in millimetres; the root group scales mm to scene units)
const std = (color: number, roughness = 0.5, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
// drawn in w x h logical pixels, stored q times denser so the print stays crisp when the camera goes close
function canvasTex(w: number, h: number, q = 1) {
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * q); cv.height = Math.round(h * q);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const g = cv.getContext('2d')!; g.scale(q, q);
  return { cv, g, tex, w, h };
}
function rng(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// photo pixel -> mm. The product photo is 576 px for the 127.5 mm width and 47..980 px for the 213.5 mm body.
const SX = 0.2214, SY = 0.2288;
const mx = (px: number) => (px - 288) * SX, my = (py: number) => (513.5 - py) * SY;

// seven-segment digit, slanted like the real LCD
const SEGS: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg', '5': 'acdfg', '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g', E: 'adefg', r: 'eg', ' ': '' };
function drawDigit(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: number, ch: string, ink: string) {
  const on = SEGS[ch] ?? '';
  const gap = t * 0.28, y0 = y + t / 2, ym = y + h / 2, yb = y + h - t / 2, cx = x + w / 2;
  const hl = w - t - gap, vl = ym - y0 - gap;
  const hex = (px: number, py: number, len: number, horiz: boolean) => {
    const a = len / 2, b = t / 2;
    const pts = horiz ? [[-a, 0], [-a + b, -b], [a - b, -b], [a, 0], [a - b, b], [-a + b, b]] : [[0, -a], [b, -a + b], [b, a - b], [0, a], [-b, a - b], [-b, -a + b]];
    g.beginPath(); pts.forEach(([qx, qy], i) => (i ? g.lineTo(px + qx, py + qy) : g.moveTo(px + qx, py + qy))); g.closePath(); g.fill();
  };
  const seg: Record<string, () => void> = {
    a: () => hex(cx, y0, hl, true), g: () => hex(cx, ym, hl, true), d: () => hex(cx, yb, hl, true),
    f: () => hex(x + t / 2, (y0 + ym) / 2, vl, false), b: () => hex(x + w - t / 2, (y0 + ym) / 2, vl, false),
    e: () => hex(x + t / 2, (ym + yb) / 2, vl, false), c: () => hex(x + w - t / 2, (ym + yb) / 2, vl, false),
  };
  for (const k of 'abcdefg') { g.fillStyle = on.includes(k) ? ink : ink + '14'; seg[k](); }
}

export function createMeter(canvas: HTMLCanvasElement, opts: { inspect?: boolean } = {}): MeterCtl {
  const inspect = !!opts.inspect; // the extended view: pan, zoom to the cursor, and go as close as you like
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  // the big stage lets the camera go to ~60 px per mm, so its printed textures are drawn up to 4x denser (capped by the GPU's texture limit)
  const Q = inspect ? Math.max(1, Math.min(4, Math.floor(renderer.capabilities.maxTextureSize / 1040))) : 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // the light is fixed: redraw the shadow only while parts move (see the loop)
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  // a studio environment: gives the clear cover, the steel and the plastic real reflections
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.7;

  const camera = new THREE.PerspectiveCamera(30, 1, inspect ? 0.02 : 0.1, inspect ? 80 : 50);
  const CAM0 = inspect ? new THREE.Vector3(5.6, 1.9, 5.2) : new THREE.Vector3(5.0, 1.75, 4.7), AIM0 = new THREE.Vector3(0, inspect ? 0 : 0.14, 0.15);
  camera.position.copy(CAM0);

  scene.add(new THREE.HemisphereLight(0xf4f6ff, 0x30333a, 0.55));
  const key = new THREE.DirectionalLight(0xffffff, 1.9);
  key.position.set(3, 5, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 5;
  key.shadow.bias = -0.0004;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fd8ff, 0.7);
  rim.position.set(-4, 2, -4);
  scene.add(rim);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: 0.26 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.3;
  ground.receiveShadow = true;
  scene.add(ground);

  const BODY_W = 126.6; // back shell, clear cover and terminal cover share one outer width (the terminal cover's rounded edge adds 1.8 mm per side)
  const root = new THREE.Group();
  root.scale.setScalar(0.01); // 1 mm = 0.01 scene units
  scene.add(root);
  const add = <T extends THREE.Mesh>(g: THREE.Object3D, m: T, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const box = (g: THREE.Object3D, w: number, h: number, d: number, mat: THREE.Material | THREE.Material[], x: number, y: number, z: number, r = 0) =>
    add(g, new THREE.Mesh(r ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d), mat), x, y, z);
  const cyl = (g: THREE.Object3D, r: number, h: number, mat: THREE.Material, x: number, y: number, z: number, axis: 'x' | 'y' | 'z' = 'z', seg = 32) => {
    const m = add(g, new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat), x, y, z);
    if (axis === 'z') m.rotation.x = Math.PI / 2; else if (axis === 'x') m.rotation.z = Math.PI / 2;
    return m;
  };

  // the part picked in the list gets a faint additive layer over its own meshes (it never touches their materials, so the red attack glow still works)
  // A band of light sweeps across the picked part (0.9 s), then a dark pause, again and again: it reads as a highlight without staying lit.
  // The band runs in world space across the part's bounding box, so a part made of several meshes gets one wave, not one per mesh.
  const HL = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uMin: { value: new THREE.Vector3() }, uLen: { value: 1 }, uDir: { value: new THREE.Vector3(0.8, 0.6, 0).normalize() }, uColor: { value: new THREE.Color(0xcfe0ff) } },
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uT; uniform vec3 uMin; uniform float uLen; uniform vec3 uDir; uniform vec3 uColor; varying vec3 vW;
      void main() {
        const float SWEEP = 0.9, PERIOD = 1.7, W = 0.22;       // seconds, seconds, band half-width (share of the part)
        float s = dot(vW - uMin, uDir) / uLen;                  // 0..1 across the part
        float t = mod(uT, PERIOD);
        float c = -W + (1.0 + 2.0 * W) * (t / SWEEP);           // band centre; past 1+W during the pause, so nothing shows
        float a = (t < SWEEP) ? 0.7 * pow(1.0 - smoothstep(0.0, W, abs(s - c)), 1.5) : 0.0;
        gl_FragColor = vec4(uColor, a);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  let picked: PartId | null = null, pickT = 0;
  const hlBox = new THREE.Box3(), hlSize = new THREE.Vector3();
  const OVER: Partial<Record<PartId, THREE.Mesh[]>> = {};
  const mark = (id: PartId, ms: THREE.Object3D[]) => ms.forEach((m) => {
    if (!(m as THREE.Mesh).isMesh || (m as THREE.InstancedMesh).isInstancedMesh) return;
    const o = new THREE.Mesh((m as THREE.Mesh).geometry, HL); o.visible = false; m.add(o); (OVER[id] ??= []).push(o);
  });
  const since = (g: THREE.Object3D, n: number) => g.children.slice(n);

  // ---------- materials
  const PC = new THREE.MeshPhysicalMaterial({ color: 0xdfe1e4, roughness: 0.45, clearcoat: 0.25, clearcoatRoughness: 0.45 });     // light-tone polycarbonate
  const PC2 = new THREE.MeshPhysicalMaterial({ color: 0xd6d9dc, roughness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.5 });
  const dark = std(0x23262b, 0.6), black = std(0x121316, 0.5);
  const steel = std(0xc3c8cc, 0.3, 0.95), brass = std(0xc9a34a, 0.32, 0.9), copper = std(0xb8733a, 0.35, 0.85);
  const chrome = std(0xe4e8eb, 0.2, 1);
  const capMat = new THREE.MeshPhysicalMaterial({ color: 0xb9c0c4, roughness: 0.1, transparent: true, opacity: 0.55, clearcoat: 1, depthWrite: false });

  // ================= BASE: back shell, hanging bracket, DIN 43857 terminal block
  const gBack = new THREE.Group();
  box(gBack, BODY_W, 140, 14, PC, 0, 36.75, -24, 3);                       // upper shell (back plate)
  box(gBack, 108, 76, 28, PC2, 0, -69, -17, 3);                           // terminal housing
  let n0 = gBack.children.length;
  box(gBack, 92.5, 40, 12, std(0xcfd1cc, 0.5), 0, -72, 2);                // terminal block carrier (92.5 mm, per datasheet)
  for (const x of [-28.25, -10.25, 10.25, 28.25]) {                       // 4 clamps, 18 / 20.5 / 18 mm apart
    box(gBack, 13, 30, 9, std(0x8c9096, 0.4, 0.8), x, -68, 11, 1);        // clamp body
    cyl(gBack, 4.2, 3, brass, x, -68, 16.5);                              // screw head
    box(gBack, 6.4, 1.2, 0.8, dark, x, -68, 18.2);
    box(gBack, 0.9, 6.4, 0.8, dark, x, -68, 18.2);
    box(gBack, 10, 1.6, 8, black, x, -91, 3);                             // wire entry
  }
  mark('terminals', since(gBack, n0)); n0 = gBack.children.length;
  box(gBack, 20, 8, 10, std(0x8f9296, 0.5), 38, -44, -4, 1);              // WAGO connector (RS-485)
  for (let i = 0; i < 4; i++) box(gBack, 3.6, 2, 3, std(0xe58a1f, 0.5), 31 + i * 4.6, -38.5, 0);
  box(gBack, 7.4, 4.6, 5, std(0xc9ccd0, 0.3, 0.9), 14, -44, -3, 0.5);     // mini-USB socket (RS-485 / comms module link)
  mark('rs485', since(gBack, n0));
  for (const x of [-52.5, 52.5]) {                                        // 105 mm fixing slots
    box(gBack, 15, 11, 3, PC2, x, -99, -29, 2);
    box(gBack, 9, 3.6, 0.6, black, x, -99, -27.4);
  }
  { // hanging bracket with its slot, above the shell
    const s = new THREE.Shape();
    s.moveTo(-9, 0); s.lineTo(9, 0); s.lineTo(9, 10); s.absarc(0, 10, 9, 0, Math.PI, false); s.lineTo(-9, 0);
    const hole = new THREE.Path(); hole.absarc(0, 10, 3.6, 0, Math.PI * 2, true); s.holes.push(hole);
    add(gBack, new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 1.4, bevelEnabled: false }), std(0xaab0b4, 0.35, 0.9)), 0, 99, -22);
  }
  root.add(gBack);

  // ================= PCB (representative layout; see the header note). Board: x -48..48, y -11..93, top face at z = -14.5
  const gPcb = new THREE.Group();
  const BW = 96, BH = 104, BCY = 41, TOPZ = -14.5;
  const bx = (x: number) => (x + 48) * 10, by = (y: number) => (93 - y) * 10;
  const P = {
    mcu: { x: 6, y: 40, w: 12, h: 12 }, afe: { x: 6, y: 20, w: 13, h: 7.6 }, key: { x: -16, y: 40, w: 10, h: 8 },
    plc: { x: 34, y: 46, w: 10, h: 10 }, drv: { x: 34, y: 30, w: 6, h: 5 }, rs: { x: -10, y: 28, w: 5, h: 4 },
  };
  // ---- layout data, in board mm. The top face is drawn as seen from the front; the bottom face as seen from behind, so its x is mirrored.
  type Pt = [number, number];
  type Lead = { x: number; y: number; nx: number; ny: number; i: number; s: string };
  const NRM: Record<string, Pt> = { n: [0, 1], s: [0, -1], e: [1, 0], w: [-1, 0] };
  // package per chip: lead sides, leads per side, pitch, lead width (0 = QFN: pads, no legs), body height
  const PKG: Record<keyof typeof P, [string, number, number, number, number]> = {
    mcu: ['nsew', 16, 0.65, 0.3, 1.6], afe: ['ns', 14, 0.65, 0.3, 1.8], key: ['ns', 8, 1.27, 0.42, 1.4],
    plc: ['nsew', 12, 0.65, 0, 0.9], drv: ['ns', 4, 1.27, 0.42, 1.4], rs: ['ns', 4, 1.0, 0.42, 1.4],
  };
  const leadsOf = (id: keyof typeof P): Lead[] => {
    const p = P[id], [sides, n, pitch] = PKG[id], out: Lead[] = [];
    for (const s of sides) for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * pitch, [nx, ny] = NRM[s];
      out.push({ x: p.x + (nx ? (nx * p.w) / 2 : o), y: p.y + (ny ? (ny * p.h) / 2 : o), nx, ny, i, s });
    }
    return out;
  };
  const LEADS = Object.fromEntries((Object.keys(P) as (keyof typeof P)[]).map((id) => [id, leadsOf(id)])) as Record<keyof typeof P, Lead[]>;
  const at = (l: Lead, d: number): Pt => [l.x + l.nx * d, l.y + l.ny * d];

  // through-hole pins (x, y, pad radius): solder joints on the back, round pads on both faces
  const THT: [number, number, number][] = [
    [-31, 20, 0.9], [-9, 20, 0.9], [-27, -1.5, 1.6], [-13, -1.5, 1.6],                 // relay coil + power tabs
    [16, 9, 0.9], [32, 9, 0.9], [16, 19, 0.9], [32, 19, 0.9],                          // supply transformer
    [39.75, 22, 0.7], [42.25, 22, 0.7], [39.75, 33, 0.7], [42.25, 33, 0.7],            // electrolytics
    [-33, 66, 1], [-7, 66, 1], [31, 10, 0.8], [45, 10, 0.8], [-36, -5, 1.8], [36, -5, 1.8], // battery, CT winding, shunt ends
    ...[0, 1, 2, 3, 4, 5].map((i) => [-16.35 + i * 2.54, 88, 0.75] as [number, number, number]),      // header
    ...[19.5, 28.5].flatMap((x) => [57, 60, 63].map((y) => [x, y, 0.75] as [number, number, number])), // PLC coupling transformer
    ...[[-36.8, 77.4], [43, 86], [42, 72]].flatMap(([x, y]) => [[-3.25, -2.25], [3.25, -2.25], [-3.25, 2.25], [3.25, 2.25]].map(([dx, dy]) => [x + dx, y + dy, 0.8] as [number, number, number])),
    ...[-44.1, -37.4].flatMap((x) => [x - 1.27, x + 1.27].map((px) => [px, 39.6, 0.6] as [number, number, number])), // optical port transceiver
  ];

  // resistors and capacitors: x, y, turned 90 degrees, size (0603 / 0805 / 1206), kind
  const SIZES = [[1.6, 0.8, 0.45, 0.8], [2.0, 1.25, 0.5, 0.85], [3.2, 1.6, 0.55, 1.0]]; // length, width, resistor height, capacitor height
  type Passive = [number, number, number, number, 'R' | 'C'];
  const PASSIVES: Passive[] = [
    [14.5, 48.5, 0, 0, 'C'], [-2.5, 48.5, 0, 0, 'C'], [14.5, 31.5, 0, 0, 'C'], [-2.5, 31.5, 0, 0, 'C'],      // decoupling at the microcontroller
    [-4, 63.5, 0, 0, 'C'], [2, 63.5, 0, 0, 'C'],                                                           // crystal load capacitors
    ...[1, 3.5, 6, 8.5, 11].map((x, i): Passive => [x, 9.5, 1, 0, i % 2 ? 'C' : 'R']),                    // RC filters on the metering inputs
    ...[1.5, 5.2, 8.9].map((y): Passive => [-3.5, y, 1, 2, 'R']),                                          // voltage divider from the mains, 1206s in series
    [34.5, 57, 1, 2, 'C'], [38.5, 57, 1, 2, 'C'],                                                          // PLC coupling
    [-14, 26.5, 0, 0, 'R'], [-14, 29.5, 0, 0, 'R'], [29.5, 28, 0, 0, 'R'], [29.5, 32, 0, 0, 'R'],          // RS-485 and line-driver resistors
    [-44.1, 37, 0, 0, 'R'], [-37.4, 37, 0, 0, 'R'], [16.5, 86, 1, 0, 'C'], [16, 26, 1, 2, 'C'], [-23, 44, 1, 1, 'C'], [-1, 88, 1, 0, 'R'], [1.5, 88, 1, 0, 'R'],
  ];

  // top layer: a short stub from every other lead out to a via, staggered (how a fine-pitch chip is fanned out)
  const VIAS: Pt[] = [], STUBS: Pt[][] = [];
  (Object.keys(P) as (keyof typeof P)[]).forEach((id) => LEADS[id].forEach((l) => {
    if (id === 'mcu' && l.s === 's') return;                   // that side runs straight to the metering chip
    if (id === 'afe' && l.s === 'n') return;
    if (l.i % 2) return;
    const end = PKG[id][3] ? 1.35 : 0.45, v = at(l, end + 1 + ((l.i / 2) % 2) * 1.1);
    STUBS.push([at(l, end), v]); VIAS.push(v);
  }));
  // metering chip -> microcontroller: nine traces pin to pin, with a 45-degree jog
  const MA: Pt[][] = [];
  for (let j = 1; j <= 9; j++) {
    const a = at(LEADS.afe.find((l) => l.s === 'n' && l.i === j)!, 1.35), b = at(LEADS.mcu.find((l) => l.s === 's' && l.i === j + 3)!, 1.35);
    MA.push([a, [a[0], a[1] + 1.6], [b[0], a[1] + 1.6 + Math.abs(b[0] - a[0])], b]);
  }
  // ground stitching around the edge
  for (let x = -42; x <= 42; x += 5) VIAS.push([x, -9], [x, 91]);
  for (let y = -4; y <= 86; y += 5) VIAS.push([-46, y], [46, y]);

  // bottom layer: buses of parallel traces (mostly horizontal, as the bottom layer usually runs), a via at each end
  const jog = (a: Pt, b: Pt): Pt[] => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    if (Math.abs(dx) >= Math.abs(dy)) { const r = (Math.abs(dx) - Math.abs(dy)) / 2, s = Math.sign(dx); return [a, [a[0] + s * r, a[1]], [b[0] - s * r, b[1]], b]; }
    const r = (Math.abs(dy) - Math.abs(dx)) / 2, s = Math.sign(dy); return [a, [a[0], a[1] + s * r], [b[0], b[1] - s * r], b];
  };
  const BUSES: [number, number, number, number, number, number][] = [ // from, to, traces, pitch
    [-5, 37, -9.5, 38.5, 4, 1], [17, 39, 24.5, 43, 5, 1], [0, 51.5, -4, 82, 4, 1], [-1.5, 13.5, -30, 1, 2, 1.2],
    [13.5, 14.5, 28, 6, 2, 1.2], [38.5, 54, 33, 61, 2, 1], [-4.5, 50.5, -35, 49, 2, 1], [20, 83, 9, 50.5, 2, 1],
  ];
  const BACK: Pt[][] = [];
  for (const [ax, ay, bx2, by2, n, pitch] of BUSES) {
    const horiz = Math.abs(bx2 - ax) >= Math.abs(by2 - ay);
    for (let i = 0; i < n; i++) {
      const o = i * pitch, a: Pt = horiz ? [ax, ay + o] : [ax + o, ay], b: Pt = horiz ? [bx2, by2 + o] : [bx2 + o, by2];
      BACK.push(jog(a, b)); VIAS.push(a, b);
    }
  }

  // ---- the two copper layers as textures
  const trace = (g: CanvasRenderingContext2D, X: (x: number) => number, pts: Pt[], c = 1) => { // corners cut at 45 degrees
    g.beginPath();
    pts.forEach(([x, y], i) => {
      if (i === 0) return g.moveTo(X(x), by(y));
      if (i === pts.length - 1) return g.lineTo(X(x), by(y));
      const [ax, ay] = pts[i - 1], [cx, cy] = pts[i + 1], d1 = Math.hypot(x - ax, y - ay) || 1, d2 = Math.hypot(cx - x, cy - y) || 1, k = Math.min(c, d1 / 2, d2 / 2);
      g.lineTo(X(x - ((x - ax) / d1) * k), by(y - ((y - ay) / d1) * k)); g.lineTo(X(x + ((cx - x) / d2) * k), by(y + ((cy - y) / d2) * k));
    });
    g.stroke();
  };
  const dot = (g: CanvasRenderingContext2D, X: (x: number) => number, x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(X(x), by(y), r * 10, 0, Math.PI * 2); g.fill(); };
  const MASK = '#14513a', GOLD = '#d2b25e', HOLE = '#0b0c0d', SILK = '#eef0ea';
  const drawVias = (g: CanvasRenderingContext2D, X: (x: number) => number) => VIAS.forEach(([x, y]) => { dot(g, X, x, y, 0.45, GOLD); dot(g, X, x, y, 0.2, HOLE); });
  const drawTht = (g: CanvasRenderingContext2D, X: (x: number) => number, tin: string) => THT.forEach(([x, y, r]) => { dot(g, X, x, y, r + 0.5, tin); dot(g, X, x, y, r * 0.45, HOLE); });
  const holes = (g: CanvasRenderingContext2D, X: (x: number) => number) =>
    [[-44, 90], [44, 90], [-44, -7], [44, -7]].forEach(([x, y]) => { dot(g, X, x, y, 1.8, '#d9c07a'); dot(g, X, x, y, 0.9, HOLE); });

  const board = canvasTex(960, 1040, Q);
  {
    const g = board.g, X = bx;
    g.fillStyle = MASK; g.fillRect(0, 0, 960, 1040);
    const grd = g.createRadialGradient(480, 520, 100, 480, 520, 720); grd.addColorStop(0, 'rgba(255,255,255,0.05)'); grd.addColorStop(1, 'rgba(0,0,0,0.18)');
    g.fillStyle = grd; g.fillRect(0, 0, 960, 1040);
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(104,201,140,0.42)';                                         // copper seen through the green mask
    g.lineWidth = 2.5; STUBS.forEach((s) => trace(g, X, s)); MA.forEach((s) => trace(g, X, s, 0.6));
    g.lineWidth = 6; [[[-36.13, 39.6], [-36.13, 37], [-23, 37]], [[-33, 66], [-33, 58], [-12, 58], [-12, 49]], [[16, 19], [16, 26]], [[-9, 20], [-4, 20], [-4, 26]]]
      .forEach((s) => trace(g, X, s as Pt[], 2));
    g.lineWidth = 14; trace(g, X, [[-27, -1.5], [-27, -6], [-13, -6], [-13, -1.5]]);   // mains path between the relay tabs
    (Object.keys(P) as (keyof typeof P)[]).forEach((id) => LEADS[id].forEach((l) => { // pads under every lead
      const qfn = !PKG[id][3], a = at(l, qfn ? -0.3 : 0.35), b = at(l, qfn ? 0.45 : 1.35), w = (qfn ? 0.3 : PKG[id][3] + 0.2) * 10;
      g.strokeStyle = GOLD; g.lineWidth = w; g.lineCap = 'butt'; g.beginPath(); g.moveTo(X(a[0]), by(a[1])); g.lineTo(X(b[0]), by(b[1])); g.stroke();
    }));
    PASSIVES.forEach(([x, y, rot, sz]) => {                                            // pads under the resistors and capacitors
      const [L, W] = SIZES[sz], ux = rot ? 0 : 1, uy = rot ? 1 : 0;
      for (const s of [-1, 1]) { const cx = x + ux * s * (L / 2), cy = y + uy * s * (L / 2); g.fillStyle = GOLD; g.fillRect(X(cx) - (rot ? W + 0.3 : 0.9) * 5, by(cy) - (rot ? 0.9 : W + 0.3) * 5, (rot ? W + 0.3 : 0.9) * 10, (rot ? 0.9 : W + 0.3) * 10); }
    });
    drawTht(g, X, GOLD); drawVias(g, X); holes(g, X);
    for (const [x, y] of [[-45, 2], [45, 80], [-30, 88]]) { dot(g, X, x, y, 1.4, '#0f3f2d'); dot(g, X, x, y, 0.5, GOLD); } // fiducials
    // silkscreen: references beside the parts, pin-1 marks, and the passives' designators
    g.fillStyle = SILK; g.strokeStyle = SILK; g.lineWidth = 1.5; g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineCap = 'round';
    g.font = '700 16px JetBrains Mono, monospace';
    const REF: Record<keyof typeof P, string> = { mcu: 'U1', afe: 'U4', key: 'U2', plc: 'U3', drv: 'U5', rs: 'U6' };
    (Object.keys(P) as (keyof typeof P)[]).forEach((id) => {
      const p = P[id], reach = PKG[id][3] ? 4.2 : 3.2;
      g.fillText(REF[id], X(p.x - p.w / 2 - reach + 0.4), by(p.y + p.h / 2 + reach - 0.6));
      dot(g, X, p.x - p.w / 2 - 1.2, p.y + p.h / 2 + 1.2, 0.45, SILK);
    });
    g.strokeRect(bx(-34), by(24), 280, 240); g.fillText('K1', bx(-33), by(26));
    g.fillText('R-SH', bx(-8), by(-9)); g.fillText('CT1', bx(32), by(13.5)); g.fillText('T1', bx(14), by(22.5)); g.fillText('BT1', bx(-34), by(75.5)); g.fillText('Y1', bx(-6), by(57.5));
    g.font = '500 9px JetBrains Mono, monospace';
    PASSIVES.forEach(([x, y, rot, sz, kind], i) => { const [, W] = SIZES[sz]; g.fillText(`${kind}${i + 1}`, X(rot ? x + W / 2 + 0.5 : x - 1), by(rot ? y : y + W / 2 + 0.9)); });
    g.font = '700 20px JetBrains Mono, monospace'; g.fillText('AD11A.1 · MAIN BOARD', bx(-30), by(-6.5));
    g.font = '500 14px JetBrains Mono, monospace'; g.fillText('illustrative layout', bx(8), by(89));
  }
  // bottom: a copper ground pour with isolation gaps around every trace, pad and via
  const boardBack = canvasTex(960, 1040, Q);
  {
    const g = boardBack.g, X = (x: number) => (48 - x) * 10, POUR = '#1d7050', CLR = '#0b3022', CU = '#3c9f73', TIN = '#c7cbce';
    g.fillStyle = MASK; g.fillRect(0, 0, 960, 1040);
    g.fillStyle = POUR; g.fillRect(15, 15, 930, 1010);
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = CLR; g.lineWidth = 9; BACK.forEach((s) => trace(g, X, s));
    VIAS.forEach(([x, y]) => dot(g, X, x, y, 0.75, CLR)); THT.forEach(([x, y, r]) => dot(g, X, x, y, r + 0.85, CLR));
    g.strokeStyle = CU; g.lineWidth = 3.5; BACK.forEach((s) => trace(g, X, s));
    g.strokeStyle = TIN; g.lineWidth = 50; g.lineCap = 'butt';                         // mains copper left bare and tinned to carry 80 A
    trace(g, X, [[-27, -1.5], [-27, -9.5]]); trace(g, X, [[-13, -1.5], [-13, -9.5]]); g.lineWidth = 40; trace(g, X, [[-36, -5], [-36, -9.5]]); trace(g, X, [[36, -5], [36, -9.5]]);
    drawTht(g, X, TIN); drawVias(g, X); holes(g, X);
    g.fillStyle = SILK; g.textBaseline = 'middle'; g.textAlign = 'center';
    g.font = '700 20px JetBrains Mono, monospace'; g.fillText('AD11A.1 · MAIN BOARD · BOTTOM', X(0), by(84));
    g.font = '500 14px JetBrains Mono, monospace'; g.fillText('illustrative layout', X(0), by(80.5));
    g.font = '700 16px JetBrains Mono, monospace'; g.fillText('94V-0', X(30), by(70)); g.strokeStyle = SILK; g.lineWidth = 1.5; g.strokeRect(X(30) - 30, by(70) - 14, 60, 28);
  }
  const fr4 = std(0x9aa27a, 0.8);                        // routed edge shows the glass-fibre laminate
  const pcb = box(gPcb, BW, BH, 1.6, [fr4, fr4, fr4, fr4, new THREE.MeshStandardMaterial({ map: board.tex, roughness: 0.5 }), new THREE.MeshStandardMaterial({ map: boardBack.tex, roughness: 0.55 })], 0, BCY, TOPZ - 0.8);
  void pcb; mark('board', [pcb]);

  // chips: moulded epoxy with soft edges, laser-etched marking, pin-1 dimple, gull-wing legs (the QFN modem has none)
  const chipMats: Record<string, THREE.MeshStandardMaterial[]> = {};
  const chip = (id: keyof typeof P, lines: string[]) => {
    const p = P[id], depth = PKG[id][4];
    const k = 16, t = canvasTex(Math.round(p.w * k), Math.round(p.h * k), Q), g = t.g;
    g.fillStyle = '#16171a'; g.fillRect(0, 0, t.w, t.h);
    g.fillStyle = '#8e9297'; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => { g.font = `${i === 0 ? 700 : 500} ${Math.min(i === 0 ? 20 : 14, t.w / 6)}px JetBrains Mono, monospace`; g.fillText(l, t.w / 2, (t.h / (lines.length + 1)) * (i + 1)); });
    g.fillStyle = '#0c0d0f'; g.beginPath(); g.arc(18, 18, 7, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#26282c'; g.lineWidth = 1.5; g.stroke();
    const top = new THREE.MeshStandardMaterial({ map: t.tex, roughness: 0.55 }), side = std(0x16171a, 0.6);
    chipMats[id] = [top, side];
    const m = box(gPcb, p.w, p.h, depth, [side, side, side, side, top, side], p.x, p.y, TOPZ + depth / 2, 0.25);
    if (id === 'mcu' || id === 'afe' || id === 'key' || id === 'plc') mark(id, [m]);
    return m;
  };
  chip('mcu', ['MCU', 'ARM Cortex-M']);
  chip('afe', ['METERING', 'AFE']);
  chip('key', ['SECURE', 'ELEMENT']);
  chip('plc', ['PRIME 1.4', 'PLC MODEM']);
  chip('drv', ['LINE DRV']);
  chip('rs', ['485']);
  {
    const s = new THREE.Shape(), T = 0.15, H = 0.75; // the leg's side profile: (out from the body, up from the board)
    s.moveTo(-0.2, H); s.lineTo(0.3, H); s.lineTo(0.6, T); s.lineTo(1.1, T); s.lineTo(1.1, 0); s.lineTo(0.5, 0); s.lineTo(0.2, H - T); s.lineTo(-0.2, H - T); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false }); geo.rotateX(Math.PI / 2); geo.translate(0, 0.15, 0);
    const all = (Object.keys(P) as (keyof typeof P)[]).filter((id) => PKG[id][3]).flatMap((id) => LEADS[id].map((l) => ({ l, id })));
    const legs = new THREE.InstancedMesh(geo, std(0xc8ccd0, 0.3, 0.9), all.length), o = new THREE.Object3D();
    all.forEach(({ l, id }, i) => {
      o.position.set(l.x, l.y, TOPZ); o.rotation.set(0, 0, Math.atan2(l.ny, l.nx)); o.scale.set(1, PKG[id][3] / 0.3, PKG[id][4] / 1.6);
      o.updateMatrix(); legs.setMatrixAt(i, o.matrix);
    });
    legs.castShadow = true; gPcb.add(legs);
  }
  // resistors (black, printed) and ceramic capacitors (tan), with tinned end caps
  {
    const n = PASSIVES.length, body = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0xffffff, 0.6), n), caps = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0xd3d6d9, 0.3, 0.9), n * 2);
    const o = new THREE.Object3D(), cR = new THREE.Color(0x1b1b1d), cC = new THREE.Color(0xb59d72);
    PASSIVES.forEach(([x, y, rot, sz, kind], i) => {
      const [L, W, Hr, Hc] = SIZES[sz], h = kind === 'R' ? Hr : Hc, e = L * 0.18;
      o.rotation.set(0, 0, rot ? Math.PI / 2 : 0);
      o.position.set(x, y, TOPZ + h / 2); o.scale.set(L - 2 * e, W, h); o.updateMatrix(); body.setMatrixAt(i, o.matrix); body.setColorAt(i, kind === 'R' ? cR : cC);
      for (const sgn of [-1, 1]) {
        o.position.set(x + (rot ? 0 : sgn * (L / 2 - e / 2)), y + (rot ? sgn * (L / 2 - e / 2) : 0), TOPZ + h / 2); o.scale.set(e, W + 0.02, h + 0.02);
        o.updateMatrix(); caps.setMatrixAt(i * 2 + (sgn > 0 ? 1 : 0), o.matrix);
      }
    });
    body.castShadow = caps.castShadow = true; gPcb.add(body, caps);
  }
  // solder joints under every through-hole pin
  {
    const geo = new THREE.CylinderGeometry(0.35, 1, 0.9, 16); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -0.45);
    const joints = new THREE.InstancedMesh(geo, std(0xc9cdd0, 0.25, 0.95), THT.length), o = new THREE.Object3D();
    THT.forEach(([x, y, r], i) => { o.position.set(x, y, TOPZ - 1.6); o.scale.set(r + 0.3, r + 0.3, Math.min(1.2, r)); o.updateMatrix(); joints.setMatrixAt(i, o.matrix); });
    gPcb.add(joints);
  }
  // 80 A latching relay, with its label
  const relayLabel = canvasTex(256, 224, Q);
  { const g = relayLabel.g; g.fillStyle = '#1c2630'; g.fillRect(0, 0, 256, 224); g.fillStyle = '#d6dde3'; g.textAlign = 'center'; g.font = '700 34px JetBrains Mono, monospace';
    g.fillText('RELAY', 128, 60); g.font = '500 26px JetBrains Mono, monospace'; g.fillText('80 A · 250 V~', 128, 110); g.fillText('LATCHING', 128, 150); g.fillText('1-POLE', 128, 188); }
  const rlMat = new THREE.MeshStandardMaterial({ map: relayLabel.tex, roughness: 0.45 }), rlSide = std(0x1c2630, 0.5);
  n0 = gPcb.children.length;
  box(gPcb, 28, 24, 22, [rlSide, rlSide, rlSide, rlSide, rlMat, rlSide], -20, 12, TOPZ + 11, 1.2);
  for (const x of [-27, -13]) box(gPcb, 8, 8, 2, copper, x, -1.5, TOPZ + 1.6);
  mark('relay', since(gPcb, n0)); n0 = gPcb.children.length;
  // shunt in the phase circuit: copper ends + manganin strip
  box(gPcb, 8, 9, 3.2, copper, -36, -5, TOPZ + 1.8); box(gPcb, 8, 9, 3.2, copper, 36, -5, TOPZ + 1.8); // clear of the corner screws
  box(gPcb, 64, 6.5, 1.6, std(0xc5a96a, 0.4, 0.8), 0, -5, TOPZ + 1.4);
  mark('shunt', since(gPcb, n0)); n0 = gPcb.children.length;
  // current transformer in the neutral: ferrite ring, winding, the neutral bar through it
  add(gPcb, new THREE.Mesh(new THREE.TorusGeometry(6, 2.6, 16, 36), std(0x3a3a3c, 0.7)), 38, 4, TOPZ + 8.6).rotation.x = Math.PI / 2;
  add(gPcb, new THREE.Mesh(new THREE.TorusGeometry(6, 3, 10, 28, Math.PI * 1.3), copper), 38, 4, TOPZ + 8.6).rotation.set(Math.PI / 2, 0.6, 0);
  box(gPcb, 3.4, 20, 2.6, copper, 38, 4, TOPZ + 8.6);
  mark('ct', since(gPcb, n0));
  // supply transformer (ferrite EE core + bobbin), two electrolytic capacitors
  box(gPcb, 20, 14, 14, std(0x3d3833, 0.75), 24, 14, TOPZ + 7, 1);
  box(gPcb, 21, 9, 10, std(0xc9b27a, 0.55), 24, 14, TOPZ + 6);
  for (const [x, y] of [[41, 22], [41, 33]]) cyl(gPcb, 4.4, 12, std(0x1f2d46, 0.4), x, y, TOPZ + 6);
  for (const [x, y] of [[41, 22], [41, 33]]) { cyl(gPcb, 4.1, 0.3, std(0xb4babf, 0.3, 0.9), x, y, TOPZ + 12.1); box(gPcb, 5, 0.35, 0.1, dark, x, y, TOPZ + 12.3); box(gPcb, 0.35, 5, 0.1, dark, x, y, TOPZ + 12.3); } // aluminium tops with the vent cross
  // backup battery in its holder (datasheet: battery, >= 20 years)
  n0 = gPcb.children.length;
  box(gPcb, 30, 17, 6, dark, -20, 66, TOPZ + 3, 1);
  cyl(gPcb, 7.2, 25, std(0xbac3c8, 0.3, 0.8), -20, 66, TOPZ + 10, 'x'); cyl(gPcb, 7.3, 13, std(0x2a2d31, 0.5), -20, 66, TOPZ + 10, 'x');
  mark('battery', since(gPcb, n0));
  // 32 kHz crystal, reed/Hall pair, PLC coupling transformer, tact switches, header, optical transceiver, SMD
  cyl(gPcb, 1.6, 8, std(0xc6cacd, 0.25, 0.95), -1, 60, TOPZ + 1.8, 'x', 16);
  mark('hall', [box(gPcb, 3.2, 3, 1.2, black, 20, 86, TOPZ + 0.6)]);                                                  // Hall sensor
  const xfmr = box(gPcb, 11, 9, 8, std(0x3a3d41, 0.6), 24, 60, TOPZ + 4, 0.8);                       // PLC coupling transformer
  const xfmrMat = xfmr.material as THREE.MeshStandardMaterial; void xfmrMat;
  for (const [x, y] of [[-36.8, 77.4], [43, 86], [42, 72]]) { box(gPcb, 6, 6, 3.4, std(0x2a2d31, 0.5), x, y, TOPZ + 1.7); cyl(gPcb, 1.6, 2, std(0xd5d7d9, 0.4), x, y, TOPZ + 4.2); }
  box(gPcb, 18, 3, 8, black, -10, 88, TOPZ + 4);
  const hp = new THREE.InstancedMesh(new THREE.BoxGeometry(0.64, 0.64, 6), brass, 6), tmp = new THREE.Object3D();
  for (let i = 0; i < 6; i++) { tmp.position.set(-10 - 6.35 + i * 2.54, 88, TOPZ + 6); tmp.updateMatrix(); hp.setMatrixAt(i, tmp.matrix); }
  gPcb.add(hp);
  const optoMat = new THREE.MeshStandardMaterial({ color: 0x1b2a40, roughness: 0.25, emissive: 0x000000 });
  for (const x of [-44.1, -37.4]) { box(gPcb, 5, 5, 3, black, x, 43.1, TOPZ + 1.5); add(gPcb, new THREE.Mesh(new THREE.SphereGeometry(2.1, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), optoMat), x, 43.1, TOPZ + 3).rotation.x = Math.PI / 2; }
  for (const [x, y] of [[-44, 90], [44, 90], [-44, -7], [44, -7]]) { cyl(gPcb, 2.8, 1.4, steel, x, y, TOPZ + 0.7); box(gPcb, 3.6, 0.6, 0.4, dark, x, y, TOPZ + 1.5); }
  root.add(gPcb);

  // ================= FRONT: printed faceplate, LCD, push button, optical port, pulse LEDs
  const gFace = new THREE.Group();
  const FK = 9, FW = Math.round(435 * SX * FK), FH = Math.round(480 * SY * FK);
  const fx = (X: number) => (X - 70) * SX * FK, fy = (Y: number) => (Y - 100) * SY * FK, fr = (p: number) => p * SX * FK;
  const face = canvasTex(FW, FH, Q);
  let owned = false;
  const SANS = '"Geologica Variable", Geologica, "Avenir Next", Arial, sans-serif', ARIAL = 'Arial, Helvetica, sans-serif';
  // the logos, symbols, barcode and wiring diagram are traced from the product photo (meterArt.ts); only plain text uses a font
  const art = (k: keyof typeof ART, color: string) => {
    const a = ART[k], g = face.g;
    g.save(); g.translate(fx(a.x0), fy(a.y0)); g.scale((SX * FK) / a.S, (SY * FK) / a.S); g.translate(0, a.H); g.scale(0.1, -0.1);
    g.fillStyle = color; g.fill(new Path2D(a.d)); g.restore();
  };
  const drawFace = () => {
    const g = face.g, ink = '#3a3b41', soft = '#46484e';
    g.clearRect(0, 0, FW, FH);
    const bgG = g.createLinearGradient(0, 0, FW, FH); bgG.addColorStop(0, '#d9dce0'); bgG.addColorStop(1, '#ccd0d5');
    g.fillStyle = bgG; g.fillRect(0, 0, FW, FH);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = soft; g.font = `700 29px ${SANS}`; g.fillText('AD11A.1-14-1', fx(336), fy(119));
    g.strokeStyle = '#8a8d90'; g.lineWidth = 3; g.strokeRect(fx(185), fy(140), fr(287), fy(229) - fy(140));          // recess around the LCD
    g.font = `400 18px ${SANS}`; g.fillStyle = soft;
    g.fillText('1000 imp/kWh', fx(252), fy(289)); g.fillText('1000 imp/kvarh', fx(329), fy(289));
    art('pulse1', soft); art('pulse2', soft);
    art('addax', '#4c474b'); art('production', soft);
    art('barcode', ink); g.fillStyle = ink; g.font = `400 28px ${ARIAL}`; g.fillText('00006309 1234 1234', fx(404), fy(358));
    art('symbols', soft);
    g.fillStyle = ink; g.font = `400 30px ${SANS}`; g.fillText('0.25–5(80) A   230 V   50 Hz', fx(390), fy(431));
    art('ce', ink); art('m20', ink); art('diagram', ink);
    g.fillStyle = ink; g.font = `400 24px ${SANS}`; g.fillText('−40 °C to 70 °C', fx(432), fy(534)); g.fillText('Made in Moldova 2020', fx(411), fy(558));
    face.tex.needsUpdate = true;
  };
  drawFace();
  // the printed text uses the app's own typeface: redraw once it has loaded
  document.fonts?.load(`700 20px "Geologica Variable"`).then(() => document.fonts.load(`400 20px "Geologica Variable"`)).then(drawFace).catch(() => {});
  const FCX = 0, FCY = my(340);
  const fpMat = new THREE.MeshStandardMaterial({ map: face.tex, roughness: 0.6 }), fpEdge = std(0xcdd0d4, 0.7);
  n0 = gFace.children.length;
  box(gFace, 435 * SX + 1.2, 480 * SY, 1.2, [fpEdge, fpEdge, fpEdge, fpEdge, fpMat, fpEdge], FCX, FCY, 12);

  mark('plate', since(gFace, n0));
  // LCD: bezel + glass with 8 seven-segment digits and the indicator symbols from the datasheet
  const LK = 10, LW = Math.round(63.5 * LK), LH = Math.round(20.4 * LK), lcd = canvasTex(LW, LH, Q);
  const drawLcd = () => {
    const g = lcd.g, ink = owned ? '#1c0f05' : '#0c110b';
    const bg = g.createLinearGradient(0, 0, 0, LH); bg.addColorStop(0, owned ? '#b8935a' : '#667262'); bg.addColorStop(1, owned ? '#a8824a' : '#566253');
    g.fillStyle = bg; g.fillRect(0, 0, LW, LH);
    g.fillStyle = ink; g.textBaseline = 'middle'; g.textAlign = 'left';
    g.save(); g.transform(1, 0, -0.12, 1, 0, 0);
    const digits = (owned ? '00000010' : '00482360').split('');
    digits.forEach((ch, i) => drawDigit(g, 56 + i * 58, 54, 44, 82, 9, ch, ink));
    g.fillStyle = ink; g.beginPath(); g.arc(56 + 5 * 58 + 49, 133, 4.2, 0, Math.PI * 2); g.fill();                   // decimal point
    [0, 1, 2, 3, 4].forEach((i) => drawDigit(g, 96 + i * 26, 10, 18, 30, 4, '  180'[i], ink));           // OBIS code row
    g.restore();
    g.fillStyle = ink; g.font = '700 21px Arial, sans-serif'; g.fillText('PA+R', 12, 24); g.font = '700 40px Arial, sans-serif'; g.fillText('T1', 568, 26);
    g.font = '700 28px Arial, sans-serif'; g.fillText('kWh', 560, 100); g.fillStyle = ink + '22'; g.fillText('kvarh', 553, 134); g.fillText('VA', 574, 162);
    g.fillStyle = ink; for (let i = 0; i < 4; i++) g.fillRect(424 + i * 10, 34 - i * 7, 7, 4 + i * 7);                 // signal bars
    g.beginPath(); g.arc(486, 24, 11, 0, Math.PI * 2); g.lineWidth = 3; g.strokeStyle = ink; g.stroke();             // comms symbol
    g.fillRect(12, 150, 30, 8); g.fillRect(12, 164, 30, 8);                                                          // meter / terminal cover state (closed)
    g.fillStyle = ink + '22'; g.fillRect(70, 150, 30, 20);
    g.fillStyle = ink; g.fillRect(540, 168, 34, 16); g.fillRect(574, 172, 5, 8);                                     // battery
    g.fillStyle = owned ? ink : ink + '22'; g.font = '700 26px Arial, sans-serif'; g.fillText('Err!', 380, 172);       // error / relay-disconnect reason
    g.fillStyle = ink; g.fillRect(470, 176, 36, 4); g.fillRect(480, 168, 4, 12);                                     // relay closed
    lcd.tex.needsUpdate = true;
  };
  drawLcd();
  n0 = gFace.children.length;
  box(gFace, 64.6, 21.6, 3.4, std(0x4b4f4c, 0.6), mx(328.5), my(184.5), 10.8, 0.6);
  const lcdMat = new THREE.MeshStandardMaterial({ map: lcd.tex, roughness: 0.32, emissive: 0xffffff, emissiveMap: lcd.tex, emissiveIntensity: 0.1 });
  add(gFace, new THREE.Mesh(new THREE.PlaneGeometry(63.5, 20.4), lcdMat), mx(328.5), my(184.5), 12.7);

  mark('lcd', since(gFace, n0)); n0 = gFace.children.length;
  // push button: dark smoky collar around a light-grey cap, as on the photo
  add(gFace, new THREE.Mesh(new THREE.CylinderGeometry(9.7, 9.9, 4, 48), new THREE.MeshPhysicalMaterial({ color: 0x3b3e43, roughness: 0.18, clearcoat: 1, transparent: true, opacity: 0.88 })), mx(122), my(175), 14.2).rotation.x = Math.PI / 2;
  add(gFace, new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.5, 7, 48), new THREE.MeshPhysicalMaterial({ color: 0xbfc1c3, roughness: 0.32, clearcoat: 0.5 })), mx(122), my(175), 17.6).rotation.x = Math.PI / 2;

  mark('button', since(gFace, n0)); n0 = gFace.children.length;
  // optical port (IEC 62056-21): thick clear collar, mauve-grey magnet disc, pale centre with the two optical windows
  const OPX = mx(100), OPY = my(325);
  { const s = new THREE.Shape(); s.absarc(0, 0, 17.9, 0, Math.PI * 2, false); const h = new THREE.Path(); h.absarc(0, 0, 14.6, 0, Math.PI * 2, true); s.holes.push(h);
    add(gFace, new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 6, bevelEnabled: false, curveSegments: 48 }), capMat), OPX, OPY, 12.6).castShadow = false; }
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x8d8385, metalness: 0.2, roughness: 0.55, emissive: 0x000000 });
  cyl(gFace, 14.4, 3.4, ringMat, OPX, OPY, 15.8, 'z', 48);
  const portMat = new THREE.MeshStandardMaterial({ color: 0xcdd0d5, metalness: 0.1, roughness: 0.4, emissive: 0x000000 });
  cyl(gFace, 8.4, 3.8, portMat, OPX, OPY, 16.8, 'z', 40);
  const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x0f1013, roughness: 0.05, clearcoat: 1, emissive: 0x000000 });
  for (const dx of [-3.4, 3.4]) { cyl(gFace, 3, 4.2, black, OPX + dx, OPY, 17.1); add(gFace, new THREE.Mesh(new THREE.CircleGeometry(2.6, 24), lensMat), OPX + dx, OPY, 19.3); }

  mark('port', since(gFace, n0));
  // two red pulse LEDs (1000 imp/kWh, 1000 imp/kvarh)
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x5a0f0f, emissive: 0xff2a1a, emissiveIntensity: 0 });
  for (const X of [252, 329]) add(gFace, new THREE.Mesh(new THREE.SphereGeometry(1.7, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), ledMat), mx(X), my(271), 12.6).rotation.x = Math.PI / 2;
  root.add(gFace);

  // ================= CLEAR METER COVER: one moulded polycarbonate shell, rounded in plan and along the front edge, slightly milky
  const gCover = new THREE.Group();
  const CT = 106.75, CB = -27, CH = CT - CB, CCY = (CT + CB) / 2, WALL = 3.4, CR = 7, FB = 1.8;
  const rrect = (w: number, h: number, r: number) => {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
    return s;
  };
  const shellMat = new THREE.MeshPhysicalMaterial({ color: 0x6c98d6, roughness: 0.06, transparent: true, opacity: 0.17, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.5, depthWrite: false, side: THREE.DoubleSide }); // clear, as before: the walls carry only a faint tint
  { const walls = rrect(BODY_W, CH, CR); walls.holes.push(rrect(BODY_W - 2 * WALL, CH - 2 * WALL, CR - WALL));
    const w = add(gCover, new THREE.Mesh(new THREE.ExtrudeGeometry(walls, { depth: 50, bevelEnabled: false, curveSegments: 16 }), shellMat), 0, CCY, -22);
    w.renderOrder = 6; w.castShadow = false;
    const f = add(gCover, new THREE.Mesh(new THREE.ExtrudeGeometry(rrect(BODY_W - 2 * FB, CH - 2 * FB, CR - FB), { depth: 2.4, bevelEnabled: true, bevelThickness: FB, bevelSize: FB, bevelSegments: 5, curveSegments: 16 }), shellMat), 0, CCY, 28);
    f.renderOrder = 6; f.castShadow = false; }
  for (const sx of [-1, 1]) {                                                                                           // chrome cross-head screw in a clear boss
    const x = sx * (BODY_W / 2 - 8), y = my(575);
    const boss = cyl(gCover, 5.6, 2.2, capMat, x, y, 31.6); boss.renderOrder = 7; boss.castShadow = false;
    cyl(gCover, 3.9, 2.4, chrome, x, y, 32.2);
    box(gCover, 5.6, 0.9, 0.5, dark, x, y, 33.5); box(gCover, 0.9, 5.6, 0.5, dark, x, y, 33.5);
  }
  root.add(gCover);

  // ================= TERMINAL COVER (opaque, DIN 43857 lower part) with its sealing screw
  const gTerm = new THREE.Group();
  { const s = new THREE.Shape(), L = -BODY_W / 2 + 1.8, R = BODY_W / 2 - 1.8, T = -25.5, B = -106;
    s.moveTo(L, T); s.lineTo(R, T); s.lineTo(R, -80); s.bezierCurveTo(R, -98, 52, -104, 36, B); s.quadraticCurveTo(0, -110.5, -36, B); s.bezierCurveTo(-52, -104, L, -98, L, -80); s.lineTo(L, T);
    const m = add(gTerm, new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 28, bevelEnabled: true, bevelThickness: 2.2, bevelSize: 1.8, bevelSegments: 4, curveSegments: 28 }), PC), 0, 0, -6);
    m.castShadow = true; }
  for (const X of [70, 497]) box(gTerm, 0.5, 76, 0.4, std(0xb9bbb6, 0.7), mx(X), -64, 26.4);                      // moulding seams
  { const x = mx(252), y = my(750);                                                                                    // sealing-screw pocket
    box(gTerm, 21, 11, 1.8, std(0xe3e5e8, 0.5), x, y, 26.2, 1.2); box(gTerm, 18, 1.8, 0.5, std(0xb9bcc0, 0.6), x, y, 27.2);
    cyl(gTerm, 4.3, 1.4, std(0x17181a, 0.6), x, y, 27.5);
    cyl(gTerm, 3.2, 2.2, chrome, x, y, 28.3); box(gTerm, 4.8, 0.8, 0.5, dark, x, y, 29.5); box(gTerm, 0.8, 4.8, 0.5, dark, x, y, 29.5); }
  root.add(gTerm);

  // assembled vs exploded offsets (mm)
  const EX = { back: [0, 0, -110], pcb: [0, 0, -35], face: [-105, 0, 45], cover: [-165, 0, 115], term: [0, -62, 92] };
  let exploded = 0, target = 0, hot: Hot = '';

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = inspect;
  controls.screenSpacePanning = true;
  controls.zoomToCursor = inspect;
  controls.minDistance = inspect ? 0.4 : 3.6;
  controls.maxDistance = inspect ? 18 : 11;
  controls.zoomSpeed = inspect ? 1.3 : 1;
  controls.target.copy(AIM0);
  controls.autoRotate = true;
  controls.autoRotateSpeed = inspect ? 0.45 : 0.7;
  let fly: { t0: number; dur: number; p0: THREE.Vector3; q0: THREE.Vector3; p1: THREE.Vector3; q1: THREE.Vector3 } | null = null;
  controls.addEventListener('start', () => { controls.autoRotate = false; fly = null; });
  const flyTo = (pos: THREE.Vector3, tgt: THREE.Vector3, dur = 800) => {
    fly = { t0: performance.now(), dur, p0: camera.position.clone(), q0: controls.target.clone(), p1: pos, q1: tgt };
    controls.autoRotate = false;
  };
  const VIEW = new THREE.Vector3(5.6, 1.9, 5.05); // camera offset of the overview pose
  const overview = (e: number) => { const q = new THREE.Vector3(-0.55 * e, -0.3 * e + (inspect ? 0.14 : 0), 0.15); return { q, p: q.clone().addScaledVector(VIEW, inspect ? 0.64 + 0.3 * e : 1) }; }; // the big stage stands closer
  if (inspect) { const o = overview(target); camera.position.copy(o.p); controls.target.copy(o.q); }

  let sized: number[] = [0, 0];
  const resize = () => {
    // layout size, not getBoundingClientRect: that one includes the opening animation's scale and would lock in a card-sized buffer
    const p = canvas.parentElement!, r = { width: p.clientWidth, height: p.clientHeight };
    if (!r.width || !r.height) return; // hidden (the extended view's dialog while closed)
    if (sized[0] === r.width && sized[1] === r.height) return; // already this size (pre-sized by warm): no reallocation
    sized = [r.width, r.height];
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / Math.max(1, r.height);
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas.parentElement!);
  resize();

  const red = new THREE.Color(0xff3b30), none = new THREE.Color(0x000000);
  const glow = (m: THREE.Material, on: boolean, k: number) => {
    const s = m as THREE.MeshStandardMaterial;
    s.emissive.copy(on ? red : none);
    s.emissiveIntensity = on ? 0.6 + 0.9 * k : 0;
  };
  const place = (g: THREE.Object3D, o: number[], e: number) => g.position.set(o[0] * e, o[1] * e, o[2] * e);
  let raf = 0, wasMoving = true, flip = 0, flipT = 0;
  const clock = new THREE.Clock();
  const loop = () => {
    const t = clock.getElapsedTime();
    exploded += (target - exploded) * 0.08;
    flip += (flipT - flip) * 0.08; gPcb.rotation.y = Math.PI * flip; // turned over to show the bottom layer
    const e = exploded;
    const moving = Math.abs(target - exploded) > 0.0004 || Math.abs(flipT - flip) > 0.0004;
    if (moving || wasMoving) renderer.shadowMap.needsUpdate = true;
    wasMoving = moving;
    root.scale.setScalar(0.01 * (1 - 0.2 * e)); // zoom out a little as the parts spread, so they stay inside the card
    place(gBack, EX.back, e); place(gPcb, EX.pcb, e); place(gFace, EX.face, e); place(gCover, EX.cover, e); place(gTerm, EX.term, e);
    if (!inspect) { controls.target.x = -0.55 * e; controls.target.y = 0.14 - 0.3 * e; } // keep the spread-out parts centred in the card
    if (fly) {
      const k = Math.min(1, (performance.now() - fly.t0) / fly.dur), ek = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      camera.position.lerpVectors(fly.p0, fly.p1, ek); controls.target.lerpVectors(fly.q0, fly.q1, ek);
      if (k >= 1) fly = null;
    }
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    glow(portMat, hot === 'port', pulse); glow(ringMat, hot === 'port', pulse); glow(optoMat, hot === 'port', pulse);
    chipMats.key.forEach((m) => glow(m, hot === 'key', pulse));
    chipMats.plc.forEach((m) => glow(m, hot === 'plc', pulse)); glow(xfmr.material as THREE.Material, hot === 'plc', pulse);
    // pulse LEDs blink with the load; a hijacked meter blinks fast
    const blink = owned ? Math.sin(t * 18) > 0 : (t * 0.9) % 1 < 0.18;
    ledMat.emissiveIntensity = blink ? 2.2 : 0;
    if (picked) { // the band follows the part while the meter explodes or the board turns over
      hlBox.makeEmpty(); OVER[picked]!.forEach((o) => hlBox.expandByObject(o.parent!));
      HL.uniforms.uMin.value.copy(hlBox.min); HL.uniforms.uLen.value = Math.max(1e-4, hlBox.getSize(hlSize).dot(HL.uniforms.uDir.value));
      HL.uniforms.uT.value = t - pickT;
    }
    controls.update();
    renderer.render(scene, camera);
    if (active) raf = requestAnimationFrame(loop);
  };
  let active = true;
  raf = requestAnimationFrame(loop);

  // anchors for fly-to: where each part sits in its group (mm), how far the camera stands (scene units), and whether it is hidden when assembled
  type Anchor = { g: keyof typeof EX; at: [number, number, number]; d: number; inside?: boolean };
  const ANCHORS: Record<PartId, Anchor> = {
    plate: { g: 'face', at: [0, FCY, 12], d: 3.3 }, port: { g: 'face', at: [OPX, OPY, 17], d: 1.5 }, lcd: { g: 'face', at: [mx(328.5), my(184.5), 12], d: 1.9 },
    button: { g: 'face', at: [mx(122), my(175), 17], d: 1.2 },
    terminals: { g: 'back', at: [0, -68, 14], d: 2.1, inside: true }, rs485: { g: 'back', at: [28, -42, 0], d: 1.7, inside: true },
    relay: { g: 'pcb', at: [-20, 12, TOPZ + 11], d: 1.8, inside: true }, shunt: { g: 'pcb', at: [0, -5, TOPZ + 2], d: 2.0, inside: true }, ct: { g: 'pcb', at: [38, 4, TOPZ + 8.6], d: 1.4, inside: true },
    battery: { g: 'pcb', at: [-20, 66, TOPZ + 10], d: 1.7, inside: true }, mcu: { g: 'pcb', at: [P.mcu.x, P.mcu.y, TOPZ + 2], d: 1.2, inside: true },
    afe: { g: 'pcb', at: [P.afe.x, P.afe.y, TOPZ + 1], d: 1.2, inside: true }, key: { g: 'pcb', at: [P.key.x, P.key.y, TOPZ + 1], d: 1.1, inside: true },
    plc: { g: 'pcb', at: [P.plc.x, P.plc.y, TOPZ + 1], d: 1.3, inside: true }, hall: { g: 'pcb', at: [20, 86, TOPZ + 1], d: 1.1, inside: true },
    board: { g: 'pcb', at: [0, BCY, 1.6 - TOPZ], d: 2.3, inside: true }, // the bottom face once the board is turned over (x and z mirror)
  };
  const pick = (id: PartId | null) => {
    picked = id && OVER[id] ? id : null; pickT = clock.getElapsedTime(); // the first wave starts at once
    (Object.keys(OVER) as PartId[]).forEach((k) => OVER[k]!.forEach((o) => { o.visible = k === id; }));
  };
  const FRONT = new THREE.Vector3(0.22, 0.18, 1).normalize();

  return {
    focus(id) {
      const a = ANCHORS[id], needs = !!a.inside && target < 1;
      flipT = id === 'board' ? 1 : 0; pick(id);
      if (needs) target = 1;
      const e = a.inside ? 1 : target, off = EX[a.g], k = 0.01 * (1 - 0.2 * e);
      const q = new THREE.Vector3(a.at[0] + off[0] * e, a.at[1] + off[1] * e, a.at[2] + off[2] * e).multiplyScalar(k);
      flyTo(q.clone().addScaledVector(FRONT, a.d), q, needs ? 1100 : 800);
      return needs;
    },
    async warm(size) {
      if (size) { renderer.setSize(size.w, size.h, false); camera.aspect = size.w / size.h; camera.updateProjectionMatrix(); sized = [size.w, size.h]; } // allocate the big buffers now, not at the click
      await renderer.compileAsync(scene, camera); renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera);
    },
    resetView(ms) { flipT = 0; pick(null); const o = overview(target); flyTo(o.p, o.q, ms); },
    home() {
      fly = null; target = exploded = 0; flip = flipT = 0; pick(null);
      camera.position.copy(CAM0); controls.target.copy(AIM0); controls.autoRotate = true; controls.update();
      renderer.shadowMap.needsUpdate = true;
    },
    begin(pose, ex) {
      target = exploded = ex ? 1 : 0; flip = flipT = 0; pick(null); fly = null; controls.autoRotate = false;
      const o = overview(target);
      camera.position.set(...(pose ? pose.p : (o.p.toArray() as [number, number, number]))); controls.target.set(...(pose ? pose.q : (o.q.toArray() as [number, number, number])));
    },
    getPose() { return { p: camera.position.toArray() as [number, number, number], q: controls.target.toArray() as [number, number, number] }; },
    moveTo(pose, ms) { flyTo(new THREE.Vector3(...pose.p), new THREE.Vector3(...pose.q), ms); },
    zoom(f) {
      const dir = camera.position.clone().sub(controls.target), d = Math.min(controls.maxDistance, Math.max(controls.minDistance, dir.length() * f));
      flyTo(controls.target.clone().add(dir.setLength(d)), controls.target.clone(), 260);
    },
    setActive(v) { if (v === active) return; active = v; if (v) raf = requestAnimationFrame(loop); else cancelAnimationFrame(raf); },
    setExploded(v) { const n = v ? 1 : 0; if (!v) flipT = 0; if (n === target) return; target = n; if (inspect) { const o = overview(n); flyTo(o.p, o.q, 900); } },
    setHot(h) { hot = h; },
    setOwned(v) { if (v !== owned) { owned = v; drawLcd(); } },
    setLabel() { /* the printed number is the same on every unit in the photo */ },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => { (x as THREE.MeshStandardMaterial).map?.dispose(); x.dispose(); });
      });
      envTex.dispose(); pmrem.dispose();
      renderer.dispose();
    },
  };
}
