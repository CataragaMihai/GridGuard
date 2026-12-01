import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { geoMercator, geoPath, geoCentroid, geoArea, type GeoPermissibleObjects } from 'd3-geo';
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior } from 'd3-zoom';
import { select } from 'd3-selection';
import { easeCubicInOut } from 'd3-ease';
import 'd3-transition';
import borders from '../geo/borders.json';
import detail from '../geo/detail.json';
import { TOWNS, PLANTS } from '../geo/places.ts';
import { BUSES, LINES, busById, LETTER, TARGET_LINE, type BusId } from '../sim/grid.ts';
import { loading } from '../sim/flow.ts';
import { CONCENTRATORS, METERS, CITY, LOCAL, BAD_DCS, WAVES } from '../sim/meters.ts';
import type { Engine, SimState } from '../sim/engine.ts';
import { t, fmt } from '../i18n.ts';
import { Legend } from './Panels.tsx';
import { MeterView, StoryPanel } from './Cluster.tsx';

const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const DIVE_SPAN = 0.2; // degrees of longitude shown across the dive
const DIVE_K = 4; // zoom level where the meter network takes over
// label offsets [dx, dy, anchor] where the default (up-right) collides with lines or nodes
const LBL: Partial<Record<string, [number, number, 'start' | 'end']>> = { STR: [-10, -8, 'end'], CERS: [12, 22, 'start'], CHI: [12, -10, 'start'] };
const MD_BUSES = BUSES.filter((b) => b.kind === 'md');
type Pt = [number, number];

// geoBoundaries rings are wound the other way from d3's spherical convention: reverse any ring set that
// d3 would read as "the whole globe minus the district".
const rewind = (g: any) => {
  if (geoArea(g) <= 2 * Math.PI) return g;
  const rev = (rings: number[][][]) => rings.map((r) => [...r].reverse());
  return g.type === 'Polygon' ? { ...g, coordinates: rev(g.coordinates) } : { ...g, coordinates: g.coordinates.map(rev) };
};
// Each district is supplied by its nearest Moldovan substation (for the blackout picture).
const DISTRICTS = detail.districts.map((d0) => {
  const d = { ...d0, g: rewind(d0.g) };
  const c = geoCentroid(d.g as GeoPermissibleObjects);
  const bus = MD_BUSES.reduce((best, b) => (Math.hypot(b.lon - c[0], b.lat - c[1]) < Math.hypot(best.lon - c[0], best.lat - c[1]) ? b : best));
  return { ...d, c, bus: bus.id as BusId };
});
const townBus = (lon: number, lat: number) =>
  DISTRICTS.reduce((best, d) => (Math.hypot(d.c[0] - lon, d.c[1] - lat) < Math.hypot(best.c[0] - lon, best.c[1] - lat) ? d : best)).bus;
const TOWN_BUS = Object.fromEntries(TOWNS.map((tw) => [tw.n, townBus(tw.lon, tw.lat)]));

// Decorative 110 kV mesh: every town tied to its two nearest towns or substations.
const MESH = (() => {
  const pts = [...TOWNS.map((tw) => [tw.lon, tw.lat]), ...MD_BUSES.map((b) => [b.lon, b.lat])] as Pt[];
  const seen = new Set<string>();
  const out: [Pt, Pt][] = [];
  pts.forEach((a, i) => {
    pts.map((b, j) => ({ j, d: Math.hypot((a[0] - b[0]) * 0.68, a[1] - b[1]) }))
      .filter((x) => x.j !== i && x.d > 0.01).sort((x, y) => x.d - y.d).slice(0, 2)
      .forEach(({ j }) => {
        const key = [Math.min(i, j), Math.max(i, j)].join('-');
        if (!seen.has(key)) { seen.add(key); out.push([a, pts[j]]); }
      });
  });
  return out;
})();

// towns whose label goes on the left, and towns dropped to keep the map readable
const END = new Set(['Ungheni', 'Cahul']);
const KEEP = new Set(['Tiraspol', 'Cahul', 'Comrat', 'Orhei', 'Ungheni', 'Soroca', 'Edineț']);

const tagW = (txt: string, px = 7.3) => txt.length * px + 14;
const CARD_H = 84; // phone step card height: keep in sync with --card-h in styles.css
const FIT_TO = { type: 'GeometryCollection', geometries: [borders.md, { type: 'MultiPoint', coordinates: BUSES.map((b) => [b.lon, b.lat]) }] } as unknown as GeoPermissibleObjects;
const NUDGE_PHONE: Record<string, [number, number]> = { 'CHI-STR': [-20, 14], 'STR-BAL': [-4, -20] }; // keeps letters off nodes and town labels

// The labels' counter-scale, the meters' size and the dive fade are written onto the few elements that use them. As CSS variables on the
// world group they restyled all ~3,300 map elements every frame, about half the frame budget of a camera move. `fresh` only fills in
// elements React mounted since the last zoom.
function applyZoom(g: SVGGElement, k: number, rel: number, fresh = false) {
  const inv = `scale(${1 / k})`, msz = `scale(${Math.max(1, Math.min(2, rel))})`, dive = Math.max(0, Math.min(1, (k - 3) / 3));
  const q = fresh ? ':not([transform])' : '';
  g.querySelectorAll(`.ns${q}`).forEach((n) => n.setAttribute('transform', inv));
  g.querySelectorAll(`.msz${q}`).forEach((n) => n.setAttribute('transform', msz));
  // the meter layer appears without a fade: changing the opacity of its ~3,000 elements cost Safari ~110 ms on the first frame
  g.querySelectorAll<SVGGElement>('.dive').forEach((n) => { n.style.visibility = k > DIVE_K ? 'inherit' : 'hidden'; });
  g.querySelectorAll<SVGGElement>('.nat').forEach((n) => { n.style.opacity = String(1 - dive); });
}

// a label anchored at a world point that keeps its screen size at any zoom (counter-scaled by applyZoom)
function At({ p, cls, children, onClick, label }: { p: Pt; cls?: string; children: React.ReactNode; onClick?: () => void; label?: string }) {
  return (
    <g transform={`translate(${p[0]},${p[1]})`} className={cls}
      {...(onClick ? { onClick, role: 'button', tabIndex: 0, 'aria-label': label, onKeyDown: (e: React.KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && onClick() } : {})}>
      <g className="ns">{children}</g>
    </g>
  );
}

// The step card's dock. Every story starts in the map's bottom-left corner; drag it by its grip and on release it snaps to the
// nearest corner, so it never ends up parked over the middle of the map. Double-click the grip to send it back.
type Spot = 'tl' | 'tr' | 'bl' | 'br';
function DraggableDock({ active, children }: { active: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState<Spot>('bl');
  useEffect(() => { if (!active) setSpot('bl'); }, [active]); // the next story starts in the corner again
  const drag = useRef<{ sx: number; sy: number } | null>(null);
  const from = useRef<DOMRect | null>(null); // where the card was when released, so the snap can glide from there
  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    ref.current!.style.transition = 'none'; // follow the pointer exactly; the snap glide turns it back on
    drag.current = { sx: e.clientX, sy: e.clientY };
  };
  const move = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current; if (!d) return;
    ref.current!.style.transform = `translate(${e.clientX - d.sx}px, ${e.clientY - d.sy}px)`; // 1:1 with the pointer, no React render
  };
  const go = (next: Spot) => { from.current = ref.current!.getBoundingClientRect(); ref.current!.style.transform = ''; if (next === spot) glide(); else setSpot(next); };
  const up = () => {
    if (!drag.current) return;
    drag.current = null;
    const el = ref.current!, map = el.parentElement!.parentElement!.getBoundingClientRect(), r = el.getBoundingClientRect();
    const cx = (r.left + r.width / 2 - map.left) / map.width, cy = (r.top + r.height / 2 - map.top) / map.height;
    go(`${cy < 0.5 ? 't' : 'b'}${cx < 0.5 ? 'l' : 'r'}` as Spot);
  };
  // FLIP: jump to the new spot, then animate from where the card was released
  const glide = () => {
    const el = ref.current, a = from.current; if (!el || !a) return;
    from.current = null;
    const b = el.getBoundingClientRect();
    el.style.transition = 'none'; el.style.transform = `translate(${a.left - b.left}px, ${a.top - b.top}px)`;
    void el.offsetWidth;
    el.style.transition = ''; el.style.transform = '';
  };
  useLayoutEffect(glide, [spot]);
  return (
    <div ref={ref} className={`storydock s-${spot}`}>
      {active && (
        <button className="grip" aria-label="Move the step card" title="Drag to a corner · double-click to put it back"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={() => go('bl')}>
          <i /><i /><i /><i /><i /><i />
        </button>
      )}
      {children}
    </div>
  );
}

export function MapView({ s, engine, phone, onExplorer }: { s: SimState; engine: Engine; phone: boolean; onExplorer?: () => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const worldRef = useRef<SVGGElement>(null);
  const packetsRef = useRef<SVGGElement>(null);
  const waveRef = useRef<SVGCircleElement>(null);
  const prevMode = useRef(s.mode);
  const kRef = useRef(1);
  const userZoom = useRef(false);
  const kDiveRef = useRef(1);
  const dcPts = useRef<Pt[]>([]);
  const sRef = useRef(s);
  sRef.current = s; // the zoom state changed because the user zoomed by hand: don't move the camera
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown>>();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [diveOn, setDiveOn] = useState(false);
  const L = s.lang;
  const engineRef = useRef(engine);

  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(wrap.current!);
    return () => ro.disconnect();
  }, []);

  // phone landscape: the cards sit right of the map instead of below it
  const land = phone && size.h < 420;
  const phoneBottom = land ? 100 : 100 + CARD_H + 8; // room under the map content when a step card shows
  const phoneRight = land ? Math.min(380, size.w * 0.48) + 32 : 16;
  const proj = useMemo(() => {
    const { w, h } = size;
    const top = phone ? (land ? 60 : 112) : 56, bottom = phone ? 100 : 48; // phone: strip + top stack above, sheet peek below
    const left = phone ? 20 : 120, right = phone ? 20 : 120;
    return geoMercator().fitExtent([[left, top], [Math.max(left + 1, w - right), Math.max(top + 1, h - bottom)]], FIT_TO);
  }, [size, phone, land]);
  const P = (lon: number, lat: number) => proj([lon, lat]) as Pt;
  const path = useMemo(() => geoPath(proj), [proj]);
  // The dive frames the whole meter network (meters, concentrators, plants, substation), centred in the map cell.
  const diveBox = useMemo(() => {
    const pts = [...METERS.map((m) => P(m.lon, m.lat)), ...CONCENTRATORS.map((c) => P(c.lon, c.lat)),
      ...Object.values(LOCAL).map((l) => P(l.lon, l.lat)), P(busById.CHI.lon, busById.CHI.lat)];
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const top = phone ? (land ? 60 : 176) : 120, bottom = phone ? phoneBottom : 72; // room for the top stack, step card, sheet
    const side = phone ? 16 : 64, right = phone ? phoneRight : 64;
    const k = Math.max(1, Math.min((size.w - side - right) / (x1 - x0 || 1), (size.h - top - bottom) / (y1 - y0 || 1)));
    return { k, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, sx: side + (size.w - side - right) / 2, sy: top + (size.h - top - bottom) / 2 };
  }, [proj, size, phone, land, phoneBottom, phoneRight]);
  const kDive = diveBox.k;
  kDiveRef.current = kDive;
  dcPts.current = CONCENTRATORS.map((c) => P(c.lon, c.lat));

  // Zoom/pan writes straight to the DOM: the transform, the label counter-scale and the dive state.
  // React only re-renders when the dive threshold is crossed, so dragging stays smooth.
  useEffect(() => {
    const svg = select(svgRef.current!);
    const z = d3zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.8, 40])
      .on('zoom', (e) => {
        const g = worldRef.current!, k = e.transform.k;
        g.setAttribute('transform', e.transform.toString());
        kRef.current = k;
        applyZoom(g, k, k / kDiveRef.current);
        svgRef.current!.classList.toggle('dived', k > DIVE_K);
        // meters grow (up to 2.6x) as you zoom past the city view; labels appear when deep
        const rel = k / kDiveRef.current;
        svgRef.current!.classList.toggle('deep', rel > 2);
        if (!svgRef.current!.classList.contains('flying')) setDiveOn(k > DIVE_K); // during a flight the panels update once it lands
        // a hand zoom across a threshold updates the app's zoom state, so the buttons always match the view
        const cur = engineRef.current.get().zoom;
        const want = k <= DIVE_K ? 'national' : rel > 1.9 || (cur === 'cluster' && rel > 1.6) ? 'cluster' : 'chisinau';
        if (e.sourceEvent && cur !== want) {
          let near = engineRef.current.get().clusterN;
          if (want === 'cluster') {
            const r = svgRef.current!.getBoundingClientRect(), [cx, cy] = e.transform.invert([r.width / 2, r.height / 2]);
            near = dcPts.current.reduce((b, p, i) => (Math.hypot(p[0] - cx, p[1] - cy) < Math.hypot(dcPts.current[b][0] - cx, dcPts.current[b][1] - cy) ? i : b), 0);
          }
          userZoom.current = true;
          engineRef.current.setZoom(want, near);
        }
      });
    z.on('start.perf', () => svgRef.current!.classList.add('moving')).on('end.perf', () => svgRef.current!.classList.remove('moving'));
    svg.call(z).on('dblclick.zoom', null);
    zoomRef.current = z;
    return () => { svg.on('.zoom', null); };
  }, []);
  useLayoutEffect(() => { const g = worldRef.current; if (g) applyZoom(g, kRef.current, kRef.current / kDiveRef.current, true); }); // new labels/meters get the current scale before paint
  // on phones the dive frames the network closer than the desktop cap: a pinch must not snap back to 40x
  useEffect(() => { zoomRef.current?.scaleExtent([0.8, phone ? 400 : 40]); }, [phone]);

  // Guard switched on: a single green wave from the southern tip (Giurgiulești) sweeps across the territory.
  useEffect(() => {
    const was = prevMode.current;
    prevMode.current = s.mode;
    const c = waveRef.current;
    if (!c || was === s.mode || s.mode !== 'after') return;
    const [ox, oy] = P(28.2, 45.47), [fx, fy] = P(27.5, 48.5); // origin and the far north
    const R = Math.hypot(fx - ox, fy - oy) * 1.15, dur = reduce() ? 500 : 1600, t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const u = Math.max(0, Math.min(1, (now - t0) / dur)), e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2; // ease-in-out: visibly leaves the south
      c.setAttribute('r', String(reduce() ? R : R * e));
      c.style.opacity = String(u < 0.75 ? 1 : 1 - (u - 0.75) / 0.25);
      if (u < 1) raf = requestAnimationFrame(tick); else c.setAttribute('r', '0');
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [s.mode]);

  // The cluster camera. The strip left of the meters (LANE) stays empty: the attacker, its credentials and the key live there.
  const LANE = phone ? 72 : 170;
  const clusterFrame = (n: number) => {
    const c = CONCENTRATORS[n];
    const pts = [P(c.lon, c.lat), ...WAVES[n].order.map((i) => P(METERS[i].lon, METERS[i].lat))];
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const top = phone ? (land ? 60 : 176) : 96, bottom = phone ? phoneBottom : 200;
    const left = phone ? 16 + LANE : LANE + 24, right = phone ? phoneRight : s.meterOpen ? 350 : 140;
    const k = Math.min((size.w - left - right) / (x1 - x0 || 1), (size.h - top - bottom) / (y1 - y0 || 1));
    const tx = left + (size.w - left - right) / 2, ty = top + (size.h - top - bottom) / 2, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return {
      k, top, bottom, target: zoomIdentity.translate(tx, ty).scale(k).translate(-cx, -cy),
      toWorld: (sx: number, sy: number): Pt => [(sx - tx) / k + cx, (sy - ty) / k + cy],
      screenX: (wx: number) => (wx - cx) * k + tx,
      screenY: (wy: number) => (wy - cy) * k + ty,
    };
  };

  // The camera follows the engine's zoom state (the dive). A layout effect, so the move starts in the frame the click renders, not one later.
  useLayoutEffect(() => {
    if (!size.w || !zoomRef.current) return;
    if (userZoom.current) { userZoom.current = false; return; }
    const svg = select(svgRef.current!);
    let target = zoomIdentity;
    if (s.zoom === 'chisinau') {
      target = zoomIdentity.translate(diveBox.sx, diveBox.sy).scale(diveBox.k).translate(-diveBox.cx, -diveBox.cy);
    } else if (s.zoom === 'cluster') {
      target = clusterFrame(s.clusterN).target;
    } else if (phone && s.step) {
      // national view during the story (the cascade): frame the grid above the step card
      const [[x0, y0], [x1, y1]] = path.bounds(FIT_TO);
      const top = land ? 60 : 112, bottom = phoneBottom;
      const k = Math.min(1, (size.w - 16 - phoneRight) / (x1 - x0 || 1), (size.h - top - bottom) / (y1 - y0 || 1));
      target = zoomIdentity.translate(16 + (size.w - 16 - phoneRight) / 2, top + (size.h - top - bottom) / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
    }
    // while the camera flies, `flying` drops what nobody can read in motion (meter labels, hit areas, ping rings): Safari repaints the whole SVG every frame
    const el = svgRef.current!, fly = !reduce();
    el.classList.toggle('flying', fly);
    const sel = fly ? svg.transition().duration(850).ease(easeCubicInOut).on('end.fly interrupt.fly', () => { el.classList.remove('flying'); setDiveOn(kRef.current > DIVE_K); }) : svg;
    (sel as any).call(zoomRef.current.transform, target);
  }, [s.zoom, s.clusterN, s.meterOpen, size.w, size.h, proj, diveBox, path, phone, land, phoneBottom, phoneRight, !!s.step]);

  // One animation loop on the engine's pausable clock: the key worm through each cluster (meter colours,
  // handshake rings, key packets hop by hop along the PLC tree), key flights between clusters, and uplink packets.
  useEffect(() => {
    const g = packetsRef.current, root = worldRef.current;
    if (!g || !root) return;
    g.innerHTML = '';
    const meters = new Map<number, Element>();
    root.querySelectorAll('[data-m]').forEach((el) => meters.set(Number(el.getAttribute('data-m')), el));
    const links = [...root.querySelectorAll('[data-e]')].map((el) => { const [dc, u, v] = el.getAttribute('data-e')!.split(':').map(Number); return { el, dc, u, v }; });
    const clear = () => { meters.forEach((el) => el.classList.remove('bad', 'q', 'hit')); links.forEach((l) => l.el.classList.remove('bad')); };
    const st = sRef.current;
    if (!st.waves.length && st.cstage < 2) { clear(); return; }
    const svgNS = 'http://www.w3.org/2000/svg';
    const pool: SVGElement[] = [];
    const dot = (i: number, x: number, y: number, r: number, cls: string) => {
      let el = pool[i];
      if (!el) { el = document.createElementNS(svgNS, 'circle'); g.appendChild(el); pool[i] = el; }
      el.setAttribute('class', cls); el.setAttribute('cx', String(x)); el.setAttribute('cy', String(y)); el.setAttribute('r', String(r));
      return i + 1;
    };
    const pos = (dc: number, n: number): Pt => (n === -1 ? P(CONCENTRATORS[dc].lon, CONCENTRATORS[dc].lat) : P(METERS[n].lon, METERS[n].lat));
    const uplinks = (st.owned.length ? st.owned : BAD_DCS).map((dc) => {
      const c = CONCENTRATORS[dc], sub = c.to === 'CHI' ? busById.CHI : LOCAL[c.to];
      return { a: P(c.lon, c.lat), b: P(sub.lon, sub.lat) };
    });
    let raf = 0;
    const tick = () => {
      const s2 = sRef.current, now = engine.vnow(), k = kRef.current;
      const q = s2.quarantined;
      const infected = new Set<string>(); // `${dc}:${node}`
      let n = 0;
      // patient zero is owned from the moment the attacker gets in
      if (s2.via === 'optical' && s2.cstage >= 2) infected.add(`${s2.target.dc}:${s2.target.node}`);
      if (s2.via === 'gsm' && s2.cstage >= 2) infected.add(`${s2.target.dc}:-1`);
      for (const w of s2.waves) {
        const tree = WAVES[w.dc].tree(w.root), el = now - w.start;
        if (w.arcFrom !== undefined && el < 0 && el > -1000) {
          // the stolen key flies from one cluster to the next
          const [x0, y0] = pos(w.arcFrom, -1), [x1, y1] = pos(w.dc, -1), u = 1 + el / 1000;
          const mx = (x0 + x1) / 2, my = Math.min(y0, y1) - Math.hypot(x1 - x0, y1 - y0) * 0.35;
          const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
          const x = (1 - e) ** 2 * x0 + 2 * (1 - e) * e * mx + e * e * x1, y = (1 - e) ** 2 * y0 + 2 * (1 - e) * e * my + e * e * y1;
          n = dot(n, x, y, 6 / k, 'keyflight');
        }
        if (el < 0) continue;
        tree.t.forEach((t, node) => { if (el >= t) infected.add(`${w.dc}:${node}`); });
        if (reduce()) continue;
        // key packets travelling along each wire of the tree
        tree.parent.forEach((p, v) => {
          const tp = tree.t.get(p)!, tv = tree.t.get(v)!;
          if (el < tp || el > tv) return;
          const u = (el - tp) / (tv - tp), [x0, y0] = pos(w.dc, p), [x1, y1] = pos(w.dc, v);
          n = dot(n, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, 4.5 / k, 'keypkt');
        });
      }
      meters.forEach((el, i) => {
        const on = infected.has(`${METERS[i].dc}:${i}`);
        if (on && !el.classList.contains('hit')) el.classList.add('hit');
        el.classList.toggle('bad', on && !q);
        el.classList.toggle('q', on && q);
        if (!on) el.classList.remove('hit');
      });
      links.forEach((l) => l.el.classList.toggle('bad', !q && infected.has(`${l.dc}:${l.u}`) && infected.has(`${l.dc}:${l.v}`)));
      // false readings climbing to the substations
      if (s2.packets && !reduce()) uplinks.forEach((u, i) => {
        for (let j = 0; j < 3; j++) {
          const f = ((now / 1300) + j / 3 + i * 0.17) % 1;
          n = dot(n, u.a[0] + (u.b[0] - u.a[0]) * f, u.a[1] + (u.b[1] - u.a[1]) * f, 4 / k, 'packet');
        }
      });
      for (let i = n; i < pool.length; i++) pool[i].setAttribute('r', '0');
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [s.waves, s.packets, s.cstage, s.via, s.owned, s.target, proj, phone, size.w > 0]);

  const curve = (a: Pt, b: Pt, bend = 0.06) => {
    const mx = (a[0] + b[0]) / 2 + (b[1] - a[1]) * bend, my = (a[1] + b[1]) / 2 - (b[0] - a[0]) * bend;
    return { d: `M${a[0]},${a[1]}Q${mx},${my} ${b[0]},${b[1]}`, mid: [(a[0] + 2 * mx + b[0]) / 4, (a[1] + 2 * my + b[1]) / 4] as Pt };
  };

  const blocked = s.phase === 'blocked';
  const meterIdx = useMemo(() => (phone ? METERS.filter((_, i) => i % 2 === 0) : METERS), [phone]);
  const goChisinau = () => engine.setZoom('chisinau');

  const renderBus = (b: (typeof BUSES)[number]) => {
    const md = b.kind === 'md';
    const dark = md && s.flow.served[b.id] < 1;
    const big = ['CHI', 'VLC', 'CERS', 'ISA'].includes(b.id);
    const [dx, dy, anchor] = LBL[b.id] ?? [10, -8, 'start'];
    const isChi = b.id === 'CHI';
    return (
      <At key={b.id} p={P(b.lon, b.lat)} cls={`bus ${isChi ? 'clickable' : ''}`}
        onClick={isChi ? goChisinau : undefined} label={isChi ? t(L, 'zoomIn') : undefined}>
        {isChi && <circle className="hit" r={18} />}
        {isChi && <circle className="beacon" r={9} />}
        <circle className={`node ${b.kind} ${dark ? 'dark' : ''} ${isChi && s.stage >= 4 && s.phase !== 'blocked' ? 'lied' : ''}`} r={md || b.id === 'ISA' ? (big ? 6 : 4.5) : 2.5} />
        {(!phone || md || b.id === 'ISA') && (
          <text className={`nlabel ${md || b.id === 'ISA' ? 'md' : ''}`} x={dx} y={dy} textAnchor={anchor}>{phone && b.id === 'CERS' ? 'CERS' : b.name}</text>
        )}
        {!phone && md && b.gen > 5 && (
          <text className="gen" x={dx} y={dy + 15} textAnchor={anchor}>{fmt(L, b.gen)} MW</text>
        )}
      </At>
    );
  };

  const world = useMemo(() => !size.w ? null : (
    <>
      <path className="near" d={path(borders.ro as GeoPermissibleObjects) ?? ''} />
      <path className="near" d={path(borders.ua as GeoPermissibleObjects) ?? ''} />
      <path className="land" d={path(borders.md as GeoPermissibleObjects) ?? ''} />
      <g clipPath="url(#mdclip)" className="gwave" aria-hidden="true">
        <circle ref={waveRef} cx={P(28.2, 45.47)[0]} cy={P(28.2, 45.47)[1]} r={0} fill="url(#gwavegrad)" />
      </g>
      {DISTRICTS.map((d) => {
        const dark = s.flow.served[d.bus] < 1;
        const chi = d.n === 'Chisinau';
        return <path key={d.n} className={`district ${dark ? 'dark' : ''} ${chi ? 'chi' : ''}`} d={path(d.g as GeoPermissibleObjects) ?? ''}
          onClick={chi ? goChisinau : undefined} />;
      })}
      {detail.rivers.filter((r) => r.n === 'Dniester').map((r, i) => r.c.map((c, j) => (
        <path key={`${i}-${j}`} className="river" d={path({ type: 'LineString', coordinates: c } as GeoPermissibleObjects) ?? ''} />
      )))}
      {MESH.map(([a, b], i) => <path key={i} className="mesh" d={curve(P(a[0], a[1]), P(b[0], b[1]), 0.04).d} />)}

      {/* simulated lines */}
      {LINES.map((l) => {
        const a = busById[l.a], b = busById[l.b];
        const bend = l.kv === 110 ? -0.12 : 0.06;
        const c = curve(P(a.lon, a.lat), P(b.lon, b.lat), bend);
        const f = s.flow.flow[l.id];
        const isFake = l.id in s.fake && !s.out.includes(l.id);
        const isTrip = s.tripped.includes(l.id);
        const isOpen = s.out.includes(l.id) && !isTrip;
        const load = loading(f, l);
        const isOver = !isTrip && !isOpen && load > 1;
        const cls = `ln kv${l.kv} ${isFake ? 'fake' : ''} ${isOpen ? 'open' : ''} ${isOver ? 'over' : ''} ${isTrip ? 'trip' : ''}`;
        const showFlow = !isFake && !isOpen && !isTrip && Math.abs(f) > 1 && l.kv !== 110;
        const dPath = f < 0 ? curve(P(b.lon, b.lat), P(a.lon, a.lat), -bend).d : c.d;
        return (
          <g key={l.id}>
            <path className={cls} d={c.d} />
            {showFlow && (
              <path className={`flowdash kv${l.kv} ${isOver ? 'over' : ''}`} d={dPath}
                style={{ ['--dur' as string]: `${Math.max(0.3, 2.4 - load * 2)}s` }} />
            )}
          </g>
        );
      })}

      {/* dive layer: Chișinău meter network. Story: patient zero (stage 1) → spreads over the PLC mesh (2)
          → concentrator + uplink corrupt (3) → the national line looks cut (4) */}
      <g className={`dive st${s.stage}`} aria-hidden="true">
        {CONCENTRATORS.map((c, i) => {
          const sub = c.to === 'CHI' ? busById.CHI : LOCAL[c.to];
          const [x1, y1] = P(c.lon, c.lat), [x2, y2] = P(sub.lon, sub.lat);
          const bad = (i === s.target.dc && s.phase !== 'idle' && s.cstage >= 5) || (s.stage >= 3 && s.owned.includes(i));
          return <line key={c.id} className={`plc ${bad ? 'bad' : ''}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
        })}
        {(() => {
          const E = WAVES.flatMap((w, dc) => w.edges.filter(([u, v]) => !phone || ((u < 0 || u % 2 === 0) && v % 2 === 0)).map(([u, v]) => {
            const pa = u === -1 ? P(CONCENTRATORS[dc].lon, CONCENTRATORS[dc].lat) : P(METERS[u].lon, METERS[u].lat);
            return { dc, u, v, pa, pb: P(METERS[v].lon, METERS[v].lat) };
          }));
          // the same mesh as two plain paths, shown only while the camera flies: Safari paints 2 shapes instead of 364 lines
          const d = (mine: boolean) => E.filter((e) => (e.dc === s.clusterN) === mine).map(({ pa, pb }) => `M${pa[0].toFixed(1)},${pa[1].toFixed(1)}L${pb[0].toFixed(1)},${pb[1].toFixed(1)}`).join('');
          return <>
            {E.map(({ dc, u, v, pa, pb }) => <line key={`${dc}:${u}:${v}`} data-e={`${dc}:${u}:${v}`} className={`meshl ${dc === s.clusterN ? 'c3' : ''}`} x1={pa[0]} y1={pa[1]} x2={pb[0]} y2={pb[1]} />)}
            <path className="meshfly c3" d={d(true)} /><path className="meshfly" d={d(false)} />
          </>;
        })()}
        {meterIdx.map((m) => {
          const i = METERS.indexOf(m);
          const [x, y] = P(m.lon, m.lat);
          return (
            <g key={i} data-m={i} className={`mtr ${m.dc === s.clusterN ? 'c3' : ''}`} transform={`translate(${x},${y})`}
              style={{ ['--i' as string]: `${((i * 37) % 97) * 0.037}s` }}
              role="button" tabIndex={-1} aria-label={t(L, 'meterN', { n: WAVES[m.dc].label.get(i)! })}
              onClick={() => engine.setMeter(true, WAVES[m.dc].label.get(i)!, m.dc)}>
              <g className="ns"><g className="msz">
                <rect className="mhit" x={-9} y={-10} width={18} height={26} />
                <circle className="hs" r={9} />
                <use href="#meter-ico" className="meter" x={-5.5} y={-6.5} width={11} height={13} />
                <text className="mlabel" y={14} textAnchor="middle">M{WAVES[m.dc].label.get(i)}</text>
              </g></g>
            </g>
          );
        })}
        {CONCENTRATORS.map((c, i) => {
          const bad = (i === s.target.dc && s.phase !== 'idle' && (s.cstage >= 5 || (s.via === 'gsm' && s.cstage >= 2))) || (s.stage >= 3 && s.owned.includes(i));
          return (
            <At key={c.id} p={P(c.lon, c.lat)} cls="dcgo" onClick={() => engine.setZoom('cluster', i)} label={t(L, 'clusterTitle', { c: i + 1 })}>
              <circle className="hit" r={16} />
              <rect className={`dc ${bad ? 'bad' : ''}`} x={-7} y={-7} width={14} height={14} transform="rotate(45)" />
              {(!phone || bad || i === s.clusterN) && <text className={`dclabel ${bad ? 'bad' : ''}`} x={13} y={5}>{t(L, 'cluster')} {i + 1}</text>}
            </At>
          );
        })}
        {Object.entries(LOCAL).map(([id, p]) => (
          <At key={id} p={P(p.lon, p.lat)}>
            <circle className="node" r={7} />
            <text className="nlabel md" x={12} y={-10}>{p.name}</text>
          </At>
        ))}
        {/* the attacker, at cluster level: parked in the empty strip beside the cluster, beam drawn to its target */}
        {s.zoom === 'cluster' && s.clusterN === s.target.dc && s.cstage >= 1 && !s.quarantined && (() => {
          const o = s.via === 'optical';
          const T = s.target;
          const p = o ? P(METERS[T.node].lon, METERS[T.node].lat) : P(CONCENTRATORS[T.dc].lon, CONCENTRATORS[T.dc].lat);
          const fr = clusterFrame(s.clusterN);
          // the card sits as near the target's height as it can without covering a substation or another cluster's marker
          const marks = [...Object.values(LOCAL).map((l) => P(l.lon, l.lat)), ...CONCENTRATORS.map((c) => P(c.lon, c.lat)), P(busById.CHI.lon, busById.CHI.lat)]
            .map((m) => [fr.screenX(m[0]), fr.screenY(m[1])]);
          const want = fr.screenY(p[1]), lo = fr.top + (phone ? 44 : 56), hi = Math.max(lo, size.h - fr.bottom - 70);
          let ly = Math.min(hi, Math.max(lo, want)), best = Infinity;
          for (let y0 = lo; ; y0 += 4) {
            const y = Math.min(y0, hi); // the last step lands exactly on the end of the range
            const clash = marks.filter(([mx, my]) => mx > -8 && mx < LANE + 90 && my > y - 52 && my < y + 86).length;
            const score = clash * 1000 + Math.abs(y - want);
            if (score < best) { best = score; ly = y; }
            if (y >= hi) break;
          }
          const pa = fr.toWorld(12 + LANE / 2, ly);
          const x1 = pa[0] + 26 / fr.k, dx = p[0] - x1, dy = p[1] - pa[1], len = Math.hypot(dx, dy) || 1, cut = (o ? 10 : 13) / fr.k;
          const creds = o ? ['IEC 62056-21', '00000000'] : ['ssh admin@', `10.20.${T.dc + 1}.1`];
          return (
            <g className="attacker">
              {s.cstage >= 2 && <line className="beam" x1={x1} y1={pa[1]} x2={p[0] - (dx / len) * cut} y2={p[1] - (dy / len) * cut} vectorEffect="non-scaling-stroke" />}
              <At p={pa}>
                <rect className="acard" x={-LANE / 2} y={s.cstage >= 2 ? -44 : -18} width={LANE} height={s.cstage >= 3 ? 108 : s.cstage >= 2 ? 78 : 52} />
                <path className="laptop" d="M-13-8h26v15h-26zM-18 8h36l-4 4h-28z" />
                <text className="atext" y={24} textAnchor="middle">{t(L, 'attacker')}</text>
                {s.cstage >= 2 && <>
                  <text className="atext mono" y={-31} textAnchor="middle">{creds[0]}</text>
                  <text className="atext mono" y={-20} textAnchor="middle">{creds[1]}</text>
                </>}
                {s.cstage >= 3 && (
                  <g className="keyglyph" transform="translate(0 41)">
                    {/* a proper key: bow with a hole, shaft, two bits */}
                    <g className="keyshape">
                      <circle cx={-8} r={5.6} />
                      <rect x={-3.5} y={-1.6} width={15} height={3.2} rx={0.8} />
                      <rect x={7.4} y={1.2} width={1.9} height={3.6} rx={0.4} />
                      <rect x={10.2} y={1.2} width={1.9} height={2.6} rx={0.4} />
                      <circle className="keyhole" cx={-8} r={2.1} />
                    </g>
                    <text className="keytag" x={0} y={18} textAnchor="middle">3A9F…C21E</text>
                  </g>
                )}
              </At>
            </g>
          );
        })()}
        <g ref={packetsRef} />
      </g>

      {/* national labels (faded out in the dive by CSS) */}
      <g className="nat">
        {!phone && !blocked && (
          <>
            <At p={P(27.0, 46.3)}><text className="country" textAnchor="middle">{t(L, 'RO')}</text></At>
            <At p={P(30.35, 48.2)}><text className="country" textAnchor="middle">{t(L, 'UA')}</text></At>
          </>
        )}
        {TOWNS.filter((tw) => KEEP.has(tw.n) && !MD_BUSES.some((b) => b.name === tw.n || Math.hypot((b.lon - tw.lon) * 0.68, b.lat - tw.lat) < 0.11) && (!phone || tw.big)).map((tw) => (
          <At key={tw.n} p={P(tw.lon, tw.lat)} cls={`town ${s.flow.served[TOWN_BUS[tw.n]] < 1 ? 'dark' : ''}`}>
            <circle r={tw.big ? 2.6 : 1.8} />
            <text x={END.has(tw.n) ? -5 : 5} y={3.5} textAnchor={END.has(tw.n) ? 'end' : 'start'} className={tw.big ? 'big' : ''}>{tw.n}</text>
          </At>
        ))}
        {!phone && PLANTS.map((pl) => (
          <At key={pl.n} p={P(pl.lon, pl.lat)} cls={`plant ${pl.kind}`}>
            <g transform="translate(-14,10)">
              {pl.kind === 'thermal' && <path d="M-6 5V-1l3-2.5V-1l3-2.5V-1l3-2.5V-8h2V5Z" />}
              {pl.kind === 'wind' && <g><path d="M0 0V-7M0 0l6 3.5M0 0l-6 3.5" /><circle r={1.4} /></g>}
            </g>
          </At>
        ))}
        {BUSES.filter((b) => b.id !== 'CHI').map(renderBus)}

        {/* line letters (stage names), with the real name in small print */}
        {LINES.filter((l) => LETTER[l.id]).map((l) => {
          const a = busById[l.a], b = busById[l.b];
          const pa = P(a.lon, a.lat), pb = P(b.lon, b.lat);
          const mx = (pa[0] + pb[0]) / 2 + (pb[1] - pa[1]) * 0.06, my = (pa[1] + pb[1]) / 2 - (pb[0] - pa[0]) * 0.06;
          const u = 0.3, p: Pt = [(1 - u) ** 2 * pa[0] + 2 * (1 - u) * u * mx + u * u * pb[0], (1 - u) ** 2 * pa[1] + 2 * (1 - u) * u * my + u * u * pb[1]];
          const hit = s.tripped.includes(l.id) || (!s.out.includes(l.id) && loading(s.flow.flow[l.id], l) > 1) || l.id in s.fake;
          const nd = phone ? NUDGE_PHONE[l.id] : undefined;
          return (
            <At key={'L' + l.id} p={nd ? [p[0] + nd[0], p[1] + nd[1]] : p} cls={`letter ${hit ? 'hit' : ''}`}>
              <rect x={-10} y={-10} width={20} height={20} />
              <text y={5} textAnchor="middle">{LETTER[l.id]}</text>
            </At>
          );
        })}

        {/* line state tags */}
        {LINES.map((l) => {
          const a = busById[l.a], b = busById[l.b];
          const c = curve(P(a.lon, a.lat), P(b.lon, b.lat), l.kv === 110 ? -0.12 : 0.06);
          const f = s.flow.flow[l.id];
          const isTrip = s.tripped.includes(l.id);
          const isOpen = s.out.includes(l.id) && !isTrip;
          const isFake = l.id in s.fake && !isOpen;
          const over = !isTrip && !isOpen && loading(f, l) > 1;
          if (blocked && l.id === TARGET_LINE) {
            const big = `${t(L, 'lineN', { n: 'B' })} · ${t(L, 'blocked')}`, sub = t(L, 'realLive', { mw: Math.round(Math.abs(f)) });
            const bw = Math.max(big.length * 12 + 28, tagW(sub) + 10);
            return (
              <At key={l.id} p={c.mid} cls="tag-ok stamp">
                <g transform={`translate(${phone ? -bw / 2 : 16},${phone ? 30 : -26})`}>
                  <rect className="tagbox" width={bw} height={52} />
                  <text className="tagl" x={12} y={24} style={{ fontSize: 17, letterSpacing: '0.14em' }}>{big}</text>
                  <text className="tagl" x={12} y={42} style={{ fontWeight: 500 }}>{sub}</text>
                </g>
              </At>
            );
          }
          let txt = '', kind = '';
          if (isTrip) { if (l.kv === 110) return null; txt = t(L, 'trippedTag'); kind = 'trip'; }
          else if (isOpen) { txt = `${t(L, 'open')} · ${fmt(L, 0)} MW`; kind = 'fake'; }
          else if (isFake) { txt = `${fmt(L, 0)} MW [${t(L, 'falseTag')}]`; kind = 'fake'; }
          else if (over) { txt = phone ? `${Math.round(loading(f, l) * 100)}%` : `${Math.round(loading(f, l) * 100)}% · ${Math.round(Math.abs(f))}/${l.limit} MW`; kind = 'over'; } // phone: the letter names the line, the % is the point
          if (!txt) return null;
          if (LETTER[l.id] && !phone) txt = `${t(L, 'lineN', { n: LETTER[l.id] })} · ${txt}`;
          const real = LETTER[l.id] && !phone ? `${a.name}–${b.name} ${l.kv} kV` : '';
          const w = Math.max(tagW(txt), real ? tagW(real, 6.2) : 0), dx = kind === 'over' ? -24 : 0, dy = kind === 'over' ? 18 : 0;
          // phone: a "fake" tag sits left of its line and an overload/trip tag right of it, so B and C don't stack
          const tx = phone ? (kind === 'fake' ? -w - 10 : 10) : -w / 2 + dx, ty = phone ? (kind === 'fake' ? -11 : 4) : -11 + dy;
          return (
            <At key={l.id} p={c.mid} cls={`tag-${kind}`}>
              <g transform={`translate(${tx},${ty})`}>
                <rect className="tagbox" width={w} height={real ? 36 : 22} />
                <text className="tagl" x={7} y={15}>{txt}</text>
                {real && <text className="tagl sub" x={7} y={29}>{real}</text>}
              </g>
            </At>
          );
        })}

        {s.phase !== 'idle' && !blocked && s.compromised > 0 && (
          <At p={P(CITY.lon, CITY.lat)}><circle className="ring" r={34} /></At>
        )}
      </g>
      {renderBus(busById.CHI)}
    </>
  ), [s.flow, s.fake, s.out, s.tripped, s.compromised, s.quarantined, s.phase, s.stage, s.cstage, s.via, s.zoom, s.clusterN, s.target, s.owned, L, proj, phone, kDive, meterIdx]);

  const darkBuses = MD_BUSES.filter((b) => s.flow.served[b.id] < 1);

  return (
    <div className="map" ref={wrap}>
      <svg ref={svgRef} role="img" aria-label={t(L, 'mapLabel')} data-zoom={s.zoom} data-guard={s.mode === 'after' ? 'on' : 'off'}>
        <defs>
          {/* smart meter: housing, LCD with a reading, status LED, two terminals */}
          <symbol id="meter-ico" viewBox="0 0 12 14">
            <rect x="0.5" y="0.5" width="11" height="13" rx="1.6" fill="currentColor" />
            <rect x="2" y="2.2" width="8" height="4.2" rx="0.5" fill="var(--bg)" />
            <rect x="3" y="3.6" width="4.2" height="1.4" fill="currentColor" opacity="0.85" />
            <circle cx="8.6" cy="9.4" r="1.1" fill="var(--bg)" />
            <rect x="2.6" y="11.4" width="1.6" height="2.6" fill="var(--bg)" />
            <rect x="7.8" y="11.4" width="1.6" height="2.6" fill="var(--bg)" />
          </symbol>
          <clipPath id="mdclip"><path d={path(borders.md as GeoPermissibleObjects) ?? ''} /></clipPath>
          <radialGradient id="gwavegrad">
            <stop offset="0" stopColor="var(--kv400)" stopOpacity="0.05" />
            <stop offset="0.78" stopColor="var(--kv400)" stopOpacity="0.07" />
            <stop offset="0.93" stopColor="var(--kv400)" stopOpacity="0.7" />
            <stop offset="1" stopColor="var(--kv400)" stopOpacity="0" />
          </radialGradient>
          <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="7" stroke="var(--alert)" strokeWidth="1.4" />
          </pattern>
        </defs>
        <g ref={worldRef}>{world}</g>
      </svg>
      <MeterView s={s} engine={engine} />

      <div className="map-ui">
        {/* left column: where you are, then the story steps */}
        <div className="leftcol">
          {s.zoom === 'cluster' ? (
            <div className="ctx">
              <h2>{t(L, 'clusterTitle', { c: s.clusterN + 1 })}</h2>
              {!phone && s.phase === 'idle' && <p>{t(L, 'clusterSub')}</p>}
            </div>
          ) : diveOn ? (
            <div className="ctx">
              <h2>{t(L, 'diveTitle')}</h2>
              <div className="divekey" hidden={s.phase !== 'idle'}>
                <span><svg width="11" height="13" style={{ color: 'var(--meter)', verticalAlign: -2, marginRight: 6 }} aria-hidden="true"><use href="#meter-ico" /></svg>{t(L, 'sq')}</span>
                <span><i style={{ background: 'var(--bg)', outline: '1.5px solid var(--ink)', transform: 'rotate(45deg) scale(.8)' }} />{t(L, 'dcLegend')}</span>
                <span><svg width="11" height="13" style={{ color: 'var(--alert)', verticalAlign: -2, marginRight: 6 }} aria-hidden="true"><use href="#meter-ico" /></svg>{t(L, 'badLegend')}</span>
              </div>
            </div>
          ) : null}
        </div>
        <DraggableDock active={!!s.step}><StoryPanel s={s} engine={engine} compact={phone} /></DraggableDock>
        {/* zoom navigation adapts to where you are */}
        <div className="zoomnav">
          {s.zoom === 'national' && !diveOn && (
            <button className="ghost" onClick={() => engine.setZoom('chisinau')}>{t(L, 'zoomIn')} →</button>
          )}
          {s.zoom !== 'cluster' && diveOn && <>
            <button className="ghost" onClick={() => engine.setZoom('national')}>← {t(L, 'backMap')}</button>
            <button className="ghost" onClick={() => engine.setZoom('cluster', s.clusterN)}>{t(L, 'zoomCluster', { c: s.clusterN + 1 })} →</button>
          </>}
          {diveOn && onExplorer && (
            // the substation the city hangs off, in 3D (Grid Explorer)
            <button className="ghost gxbtn" onClick={onExplorer}>
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M8 1.5 14 5v6l-6 3.5L2 11V5z M2 5l6 3.5L14 5 M8 8.5V14.5" /></svg>
              {t(L, 'gxOpen')}
            </button>
          )}
          {s.zoom === 'cluster' && <>
            <button className="ghost" onClick={() => engine.setZoom('national')}>← {t(L, 'backMap')}</button>
            <button className="ghost" onClick={() => engine.setZoom('chisinau')}>← {t(L, 'backCity')}</button>
          </>}
        </div>
        {!phone && <div data-hide={diveOn} className="legendwrap"><Legend L={L} /></div>}
        {darkBuses.length > 0 && !diveOn && !phone && (
          <div className="blackoutnote" role="status">
            <b>{t(L, 'noPower')}</b> {darkBuses.map((b) => b.name).join(' · ')}
          </div>
        )}
      </div>
    </div>
  );
}
