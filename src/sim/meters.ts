// Deterministic smart-meter layout for the Chișinău zoom dive.
// Each square stands for ~500 real meters; concentrators (DLMS/COSEM over PLC) relay them to a substation.

export interface Concentrator { id: string; lon: number; lat: number; to: 'CHI' | 'CET1' | 'CET2' }
export interface Meter { dc: number; lon: number; lat: number; rank: number; bad: boolean; seed: boolean; spread: number }

export const CITY = { lon: 28.845, lat: 47.018 };
export const LOCAL = {
  CET1: { lon: 28.842, lat: 47.041, name: 'CET-1' },
  CET2: { lon: 28.905, lat: 46.977, name: 'CET-2' },
};

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r = rng(2026);
export const BAD_DCS = [2, 6, 10, 11]; // DC-03, DC-07, DC-11, DC-12: default vendor key, attacker-owned

export const CONCENTRATORS: Concentrator[] = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2 + r() * 0.3;
  const d = 0.022 + r() * 0.042;
  const lon = CITY.lon + Math.cos(a) * d * 1.35;
  const lat = CITY.lat + Math.sin(a) * d * 0.9;
  const to = lat > 47.03 ? 'CET1' : lon > 28.88 ? 'CET2' : 'CHI';
  return { id: `DC-${String(i + 1).padStart(2, '0')}`, lon, lat, to };
});

export const METERS: Meter[] = [];
CONCENTRATORS.forEach((c, dc) => {
  for (let k = 0; k < 26; k++) { // 14 x 26 = 364 icons ≈ 364,000 meters (≈ Chișinău's households)
    // Box-Muller cluster around the concentrator
    const u = Math.max(1e-6, r()), v = r();
    const m = 0.0025 + Math.sqrt(-2 * Math.log(u)) * 0.0052; // sparse: no meter sits on its concentrator
    METERS.push({ dc, lon: c.lon + Math.cos(2 * Math.PI * v) * m * 1.35, lat: c.lat + Math.sin(2 * Math.PI * v) * m, rank: 0, bad: false, seed: false, spread: 0 });
  }
});
// Spread each cluster's meters apart (simple repulsion) so no two icons overlap when you zoom in.
for (let it = 0; it < 60; it++) {
  for (let i = 0; i < METERS.length; i++) for (let j = i + 1; j < METERS.length; j++) {
    const a = METERS[i], b = METERS[j];
    if (a.dc !== b.dc) continue;
    const dx = (b.lon - a.lon) * 0.68, dy = b.lat - a.lat, d = Math.hypot(dx, dy), min = 0.0034;
    if (d >= min || d === 0) continue;
    const push = (min - d) / 2 / d;
    a.lon -= (dx * push) / 0.68; a.lat -= dy * push; b.lon += (dx * push) / 0.68; b.lat += dy * push;
  }
}

// Compromised: the attacker owns one "patient zero" meter per bad concentrator; the infection then spreads
// meter-to-meter over the PLC mesh (spread = 0..1 by distance from patient zero) until it reaches the concentrator.
let rank = 0;
for (const dc of BAD_DCS) {
  const cluster = METERS.filter((m) => m.dc === dc);
  const c = CONCENTRATORS[dc];
  // patient zero: the meter farthest from the concentrator, so the spread visibly travels toward it
  const seed = cluster.reduce((a, m) => (Math.hypot(m.lon - c.lon, m.lat - c.lat) > Math.hypot(a.lon - c.lon, a.lat - c.lat) ? m : a));
  const far = Math.max(...cluster.map((m) => Math.hypot(m.lon - seed.lon, m.lat - seed.lat)));
  for (const m of cluster) { m.bad = true; m.rank = rank++; m.spread = Math.hypot(m.lon - seed.lon, m.lat - seed.lat) / far; }
  seed.seed = true;
}
// PLC mesh: per cluster, a minimum spanning tree over the meters and the concentrator (node -1), so the network is connected.
export const MESH_LINKS: [number, number][] = []; // meter–meter links (for drawing)
export interface WaveTree { t: Map<number, number>; parent: Map<number, number> } // node → arrival ms, node → parent (-1 = concentrator)
export const WAVES: { seed: WaveTree; dc: WaveTree; order: number[]; label: Map<number, number>; edges: [number, number][]; tree: (root: number) => WaveTree }[] = [];
const HOP = 170, PER_DEG = 32000; // ms per hop + per degree of wire length
CONCENTRATORS.forEach((c, dc) => {
  const idx = METERS.map((m, i) => (m.dc === dc ? i : -2)).filter((i) => i >= 0);
  const nodes = [-1, ...idx];
  const pos = (n: number) => (n === -1 ? c : METERS[n]);
  const d = (a: number, b: number) => Math.hypot((pos(a).lon - pos(b).lon) * 0.68, pos(a).lat - pos(b).lat);
  // Prim
  const inTree = new Set([-1]);
  const edges: [number, number][] = [];
  while (inTree.size < nodes.length) {
    let best: [number, number] = [-1, -1], bd = Infinity;
    for (const u of inTree) for (const v of nodes) if (!inTree.has(v)) { const dd = d(u, v); if (dd < bd) { bd = dd; best = [u, v]; } }
    inTree.add(best[1]);
    edges.push(best);
  }
  edges.forEach(([u, v]) => { if (u >= 0 && v >= 0) MESH_LINKS.push([u, v]); });
  const adj = new Map<number, number[]>(nodes.map((n) => [n, []]));
  edges.forEach(([u, v]) => { adj.get(u)!.push(v); adj.get(v)!.push(u); });
  const tree = (root: number): WaveTree => {
    const t = new Map([[root, 0]]), parent = new Map<number, number>();
    const q = [root];
    while (q.length) {
      const u = q.shift()!;
      for (const v of adj.get(u)!) if (!t.has(v)) { t.set(v, t.get(u)! + HOP + d(u, v) * PER_DEG); parent.set(v, u); q.push(v); }
    }
    return { t, parent };
  };
  const seed = idx.find((i) => METERS[i].seed) ?? idx[0];
  // stage numbering: meters by distance from the concentrator, and patient zero is always "M7"
  const order = [...idx].sort((a, b) => d(-1, a) - d(-1, b));
  const label = new Map(order.map((m, k) => [m, k + 1]));
  if (METERS[seed].seed) { const other = order[6]; const sl = label.get(seed)!; label.set(seed, 7); label.set(other, sl); }
  const cache = new Map<number, WaveTree>();
  const treeFrom = (root: number) => { if (!cache.has(root)) cache.set(root, tree(root)); return cache.get(root)!; };
  WAVES.push({ seed: treeFrom(seed), dc: treeFrom(-1), order, label, edges, tree: treeFrom });
});
export const BAD_COUNT = rank;
export const METERS_PER_SQUARE = 1000; // real meters behind each icon

// meter index for a cluster (0-based dc) and its stage label (1-based "M7")
export const meterAt = (dc: number, label: number) => {
  for (const [m, l] of WAVES[dc].label) if (l === label) return m;
  return WAVES[dc].order[0];
};
export const clusterSize = (dc: number) => WAVES[dc].order.length;
