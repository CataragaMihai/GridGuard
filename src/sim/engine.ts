import { BUSES, LINES, busById, lineById, LETTER, TARGET_LINE, OVERLOAD_LINE, type BusId } from './grid.ts';
import { solve, loading, type FlowResult } from './flow.ts';
import { BAD_DCS, CONCENTRATORS, METERS, METERS_PER_SQUARE, WAVES, meterAt, clusterSize } from './meters.ts';
import { HOMES_PER_MW } from '../geo/places.ts';
import type { Lang } from '../i18n.ts';
import { liveSnapshot, warmGuard } from './testbench.ts';
import type { Report, Decision } from '../guard/gridguard.ts';

export type Tone = 'cmd' | 'out' | 'dim' | 'alert' | 'ok' | 'head' | 'what' | 'how';
export type Check = 'idle' | 'pass' | 'fail';
export type Mode = 'before' | 'after';
export type Phase = 'idle' | 'attack' | 'fooled' | 'overload' | 'cascade' | 'blackout' | 'blocked';
export interface Wave { dc: number; start: number; root: number; arcFrom?: number } // root: meter index, or -1 = concentrator
export interface LogLine { id: number; k: string; p?: Record<string, string | number>; tone: Tone; raw?: string }
export interface Target { dc: number; label: number; node: number }

export interface SimState {
  mode: Mode;
  phase: Phase;
  zoom: 'national' | 'chisinau' | 'cluster';
  clusterN: number; // the cluster in focus (0-based)
  via: 'optical' | 'gsm';
  target: Target; // the meter (optical) or the concentrator (gsm) the attacker gets into
  step: number; // story step 1..7 (0 = not started)
  held: boolean; // stepping by hand: the story waits on the current step
  cstage: number; // cluster story: 2 access, 3 key extracted, 4 key opens the cluster, 5 concentrator accepts
  meterOpen: boolean; // the 3D view of a meter
  meterN: number; // its label (M7)
  meterDc: number; // its cluster
  paused: boolean;
  waves: Wave[]; // key-spread waves through a cluster's PLC mesh, timed on the engine's virtual clock
  owned: number[]; // clusters reached by the stolen key
  out: string[]; // lines out of service (opened by the EMS or tripped)
  tripped: string[];
  fake: Record<string, number>; // telemetry the dispatcher sees instead of the truth
  compromised: number; // meters reporting false data (icons; × METERS_PER_SQUARE real meters)
  stage: number; // city story: 2 other clusters, 3 uplinks, 4 line looks cut
  packets: boolean;
  quarantined: boolean;
  flow: FlowResult;
  freq: number;
  checks: { balance: Check; neighbors: Check; curve: Check; pmu: Check };
  guard: { report: Report; decision: Decision } | null; // GridGuard's verdict on the current telemetry (After mode)
  log: LogLine[];
  lang: Lang;
  theme: 'dark' | 'light';
}

export const STEPS = 7;
// the title key of each story step, for the steps panel
export function stepKeys(s: Pick<SimState, 'via' | 'mode'>) {
  const a = s.mode === 'after';
  return [s.via === 'gsm' ? 'st1g' : 'st1o', 'st2', 'st3', 'st4', 'st5', a ? 'st6a' : 'st6b', a ? 'st7a' : 'st7b'];
}

const BASE = solve(new Set());
export const BASE_FLOW = BASE;
const FAKE_DELTA = Math.round(Math.abs(BASE.flow[TARGET_LINE])); // MW really flowing on line B, which the attacker reports as 0
// the meters can only hide part of it (Chișinău's night load is 300 MW: reporting it negative would be caught at once);
// the rest is shown as arriving over other lines
export const METER_LIE = 200;
const kvName = (id: string) => { const l = lineById[id]; return LETTER[id] ?? `${l.a}–${l.b} ${l.kv} kV`; };
const mdShed = (f: FlowResult) => BUSES.filter((b) => b.kind === 'md').reduce((t, b) => t + b.load * (1 - f.served[b.id]), 0);
const span = (dc: number, root: number) => Math.max(...WAVES[dc].tree(root).t.values());
const DEFAULT_TARGET: Target = { dc: 2, label: 7, node: meterAt(2, 7) };

let nextId = 1;
const line = (k: string, tone: Tone = 'out', p?: LogLine['p']): LogLine => ({ id: nextId++, k, p, tone });

function initial(lang: Lang, theme: SimState['theme'], mode: Mode): SimState {
  return {
    mode, phase: 'idle', zoom: 'national', clusterN: 2, via: 'optical', target: DEFAULT_TARGET, step: 0, held: false,
    cstage: 0, meterOpen: false, meterN: 7, meterDc: 2, paused: false, waves: [], owned: [], out: [], tripped: [], fake: {},
    compromised: 0, stage: 0, packets: false, quarantined: false,
    flow: BASE, freq: 50.03, checks: { balance: 'idle', neighbors: 'idle', curve: 'idle', pmu: 'idle' }, guard: null,
    log: [line('welcome', 'dim')], lang, theme,
  };
}

export class Engine {
  state: SimState;
  private listeners = new Set<() => void>();
  // A pausable virtual clock: every scheduled step keeps its due time; pausing freezes the clock.
  private timers: { id: number; due: number; fire: () => void }[] = [];
  private pausedAt: number | null = null;
  private offset = 0;
  vnow = () => (this.pausedAt ?? performance.now()) - this.offset;

  constructor(lang: Lang = 'ro', theme: SimState['theme'] = 'dark', mode: Mode = 'before') {
    this.state = initial(lang, theme, mode);
  }

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => this.listeners.delete(fn); };
  get = () => this.state;

  private set(patch: Partial<SimState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((f) => f());
  }
  private say(...ls: LogLine[]) { this.set({ log: [...this.state.log, ...ls].slice(-200) }); }
  private at(ms: number, fn: () => void) {
    const t = { id: 0, due: this.vnow() + ms, fire: () => {} };
    t.fire = () => { this.timers = this.timers.filter((x) => x !== t); fn(); };
    t.id = window.setTimeout(t.fire, ms);
    this.timers.push(t);
  }
  private clearTimers() { this.timers.forEach((t) => clearTimeout(t.id)); this.timers = []; }
  private unfreeze() { if (this.pausedAt !== null) { this.offset += performance.now() - this.pausedAt; this.pausedAt = null; } }

  pause() {
    if (this.pausedAt !== null || this.state.phase === 'idle') return;
    this.pausedAt = performance.now();
    this.timers.forEach((t) => clearTimeout(t.id));
    this.set({ paused: true });
  }
  resume() {
    if (this.pausedAt !== null) {
      this.unfreeze();
      this.timers.forEach((t) => { t.id = window.setTimeout(t.fire, Math.max(0, t.due - this.vnow())); });
    }
    // stepping by hand left the story waiting: carry on from the current step
    if (this.state.held && this.state.step > 0 && this.state.step < STEPS) { this.set({ held: false }); this.auto(this.state.step); }
    this.set({ paused: false });
  }
  private get running() { return this.state.phase !== 'idle'; }

  reset(silent = false) {
    this.clearTimers();
    this.unfreeze();
    const { lang, theme, mode, log } = this.state;
    this.state = { ...initial(lang, theme, mode), log: silent ? log : [...log, line('reset', 'dim')] };
    this.listeners.forEach((f) => f());
  }

  setMode(mode: Mode) {
    if (mode === this.state.mode) return;
    const wasRunning = this.running;
    this.state = { ...this.state, mode };
    if (wasRunning) this.reset(true);
    this.say(line(mode === 'after' ? 'guardOn' : 'guardOff', mode === 'after' ? 'ok' : 'dim'));
  }
  setZoom(zoom: SimState['zoom'], clusterN = this.state.clusterN) {
    this.set({ zoom, clusterN, meterOpen: zoom === 'cluster' ? this.state.meterOpen : false });
  }
  setMeter(open: boolean, n = this.state.meterN, dc = this.state.zoom === 'cluster' ? this.state.clusterN : this.state.meterDc) {
    this.set({ meterOpen: open, meterN: n, meterDc: dc, clusterN: open ? dc : this.state.clusterN, zoom: open ? 'cluster' : this.state.zoom });
  }
  setLang(lang: Lang) { this.set({ lang }); }
  setTheme(theme: SimState['theme']) { this.set({ theme }); }

  run(input: string) {
    const raw = input.trim();
    if (!raw) return;
    const [cmd, ...args] = raw.toLowerCase().split(/\s+/);
    this.say({ ...line('', 'cmd'), raw });
    const num = (word: string) => { const i = args.indexOf(word); return i >= 0 ? parseInt(args[i + 1]) : NaN; };
    switch (cmd) {
      case 'help': return this.say(...['help1', 'help8', 'help9', 'help7', 'help2', 'help3', 'help4', 'help6', 'help5'].map((k) => line(k, 'dim')));
      case 'clear': return this.set({ log: [] });
      case 'pause': return this.pause();
      case 'resume': case 'continue': case 'play': return this.resume();
      case 'next': return this.goto(this.state.step + 1);
      case 'prev': case 'back': return this.goto(this.state.step - 1);
      case 'step': return this.goto(parseInt(args[0]));
      case 'reset': return this.reset();
      case 'theme': return this.setTheme(args[0] === 'light' || args[0] === 'dark' ? args[0] : this.state.theme === 'dark' ? 'light' : 'dark');
      case 'lang': return ['ro', 'en', 'ru'].includes(args[0]) ? this.setLang(args[0] as Lang) : this.say(line('unknown', 'alert', { c: raw }));
      case 'zoom': {
        const c = num('cluster') || parseInt(args[1]);
        if (args[0] === 'out' || args[0] === 'map') return this.setZoom('national');
        if (args[0] === 'cluster') return this.setZoom('cluster', c >= 1 && c <= CONCENTRATORS.length ? c - 1 : this.state.clusterN);
        return this.setZoom('chisinau');
      }
      case 'inspect': {
        const m = num('meter') || parseInt(args[args.length - 1]), c = num('cluster');
        const dc = c >= 1 && c <= CONCENTRATORS.length ? c - 1 : this.state.zoom === 'cluster' ? this.state.clusterN : 2;
        return this.setMeter(true, m >= 1 && m <= clusterSize(dc) ? m : 7, dc);
      }
      case 'close': return this.set({ meterOpen: false });
      case 'guard': case 'mode':
        return this.setMode(args[0] === 'off' || args[0] === 'before' ? 'before' : 'after');
      case 'status': {
        const s = this.state;
        return this.say(line('status', 'out', {
          f: s.freq.toFixed(2), c: (646.3 - s.flow.shed).toFixed(1), i: s.flow.slack.toFixed(1),
          m: s.compromised * METERS_PER_SQUARE, o: s.out.length ? s.out.map(kvName).join(', ') : '0',
        }));
      }
      case 'scan':
        this.setZoom('chisinau');
        return this.say(
          line('scan', 'out', { n: CONCENTRATORS.length, k: METERS.length * METERS_PER_SQUARE }),
          line('scanBad', 'alert', { list: BAD_DCS.map((i) => i + 1).join(', ') }),
        );
      case 'attack': case 'flood': {
        if (this.running) return this.say(line('busy', 'alert'));
        // attack [meter N] [cluster C] [--via optical|gsm]; a meter implies the optical path
        const c = num('cluster'), m = num('meter');
        const dc = c >= 1 && c <= CONCENTRATORS.length ? c - 1 : this.state.zoom === 'cluster' ? this.state.clusterN : 2;
        const label = m >= 1 && m <= clusterSize(dc) ? m : 7;
        const v = args.indexOf('--via');
        const via = v >= 0 && args[v + 1] === 'gsm' ? 'gsm' : 'optical';
        return this.attack({ dc, label, node: meterAt(dc, label) }, via);
      }
      default: return this.say(line('unknown', 'alert', { c: raw }));
    }
  }

  // ---------- the story, as 7 steps ----------
  // Each step can be applied live (animations and sub-timers) or instantly (when jumping), and prints
  // a short block: what happened, what the attacker did, and why it works.

  private others() { return BAD_DCS.filter((i) => i !== this.state.target.dc).slice(0, 3); }
  private params() {
    const s = this.state, o = this.others();
    const n = clusterSize(s.target.dc) + o.reduce((a, i) => a + clusterSize(i), 0);
    const C = lineById[OVERLOAD_LINE];
    const flowC = Math.abs(solve(new Set([TARGET_LINE])).flow[OVERLOAD_LINE]);
    const end = this.cascadeEnd();
    const shed = mdShed(end.flow);
    return {
      m: s.target.label, c: s.target.dc + 1, ip: `10.20.${s.target.dc + 1}.1`, list: o.map((i) => i + 1).join(', '),
      n: n * METERS_PER_SQUARE, d: METER_LIE, rest: FAKE_DELTA - METER_LIE, mw: Math.round(flowC), lim: C.limit, pct: Math.round((flowC / C.limit) * 100),
      shed: Math.round(shed), homes: Math.round((shed * HOMES_PER_MW) / 1000) * 1000,
      dark: BUSES.filter((b) => b.kind === 'md' && end.flow.served[b.id as BusId] < 1).map((b) => b.name).join(', '),
      real: FAKE_DELTA, k: 0, total: STEPS,
    };
  }
  // the text of a step: title, what happened, why it works (shared by the terminal and the step card)
  stepText(k: number) {
    const keys = stepKeys(this.state), p = { ...this.params(), k };
    // steps 1–3 differ by entry path (o/g), steps 6–7 by protection mode (b/a)
    const sfx = k <= 3 ? (this.state.via === 'gsm' ? 'g' : 'o') : k >= 6 ? (this.state.mode === 'after' ? 'a' : 'b') : '';
    return { title: keys[k - 1], what: `s${k}${sfx}w`, how: `s${k}${sfx}h`, p };
  }
  private block(k: number) {
    const { title: base, what, how, p } = this.stepText(k);
    const attackSide = !(this.state.mode === 'after' && k >= 6);
    this.say(line(base, 'head', p), line(what, attackSide ? 'what' : 'ok', p), line(how, 'how', p));
    const gr = this.state.guard;
    if (k === 6 && gr && this.state.mode === 'after') {
      for (const c of gr.report.checks) this.say({ ...line('', c.ok ? 'dim' : 'alert'), tone: c.ok ? 'dim' : 'alert', raw: `   [${c.id}] ${c.ok ? 'OK' : 'ANOMALIE'} · ${c.summary}` } as LogLine);
      this.say({ ...line('', gr.decision.approved ? 'alert' : 'ok'), raw: `   [authorize] open ${TARGET_LINE}: ${gr.decision.approved ? 'APPROVED' : 'BLOCKED'} · ${gr.decision.reason}` } as LogLine);
    }
  }

  private attack(target: Target, via: 'optical' | 'gsm') {
    this.set({ phase: 'attack', via, target, clusterN: target.dc, step: 0, held: false });
    this.setZoom('chisinau', target.dc);
    this.say(line('a1', 'dim', { n: CONCENTRATORS.length }));
    this.at(1300, () => { this.apply(1, true); this.block(1); this.auto(1); });
  }

  // how long each step plays before the next one starts (auto mode)
  private duration(k: number) {
    const s = this.state, o = this.others();
    const root = s.via === 'optical' ? s.target.node : -1;
    if (k === 3) return 400 + span(s.target.dc, root) + 1500;
    if (k === 4) return 1100 + (o.length - 1) * 350 + Math.max(0, ...o.map((i) => span(i, -1))) + 1700;
    if (k === 6) return s.mode === 'after' ? 3600 : 6200;
    return [0, 2800, 2700, 0, 0, 3200][k] ?? 3000;
  }
  private auto(k: number) {
    if (k >= STEPS) return;
    this.at(this.duration(k), () => {
      if (this.state.held) return;
      this.apply(k + 1, true);
      this.block(k + 1);
      this.auto(k + 1);
    });
  }

  // jump to a step by hand: the story is rebuilt up to it, the current step plays, and auto-advance stops
  goto(k: number) {
    if (!Number.isFinite(k)) return;
    k = Math.max(1, Math.min(STEPS, k));
    if (!this.running) {
      this.set({ phase: 'attack', target: this.state.target, clusterN: this.state.target.dc });
    }
    this.clearTimers();
    this.unfreeze();
    const { lang, theme, mode, log, via, target } = this.state;
    this.state = { ...initial(lang, theme, mode), log, via, target, clusterN: target.dc, phase: 'attack', held: true };
    for (let i = 1; i < k; i++) this.apply(i, false);
    this.apply(k, true);
    this.block(k);
    this.set({ held: true, paused: false });
  }

  private apply(k: number, live: boolean) {
    const s = this.state, o = s.via === 'optical', T = s.target;
    const now = this.vnow(), done = now - 1e6; // waves that already finished
    const root = o ? T.node : -1;
    switch (k) {
      case 1: // access
        this.set({ step: 1, zoom: 'cluster', clusterN: T.dc, cstage: 2, meterOpen: o, meterN: T.label, meterDc: T.dc });
        break;
      case 2: // key extracted
        this.set({ step: 2, zoom: 'cluster', clusterN: T.dc, cstage: 3, meterOpen: o, meterN: T.label, meterDc: T.dc });
        break;
      case 3: { // the key opens the whole cluster, meter by meter
        this.set({
          step: 3, zoom: 'cluster', clusterN: T.dc, cstage: live ? 4 : 5, meterOpen: false, owned: [T.dc],
          compromised: clusterSize(T.dc), waves: [{ dc: T.dc, start: live ? now + 400 : done, root }],
        });
        if (live) this.at(400 + span(T.dc, root) + 200, () => this.set({ cstage: 5 }));
        break;
      }
      case 4: { // same key, other clusters
        const oth = this.others();
        const n = clusterSize(T.dc) + oth.reduce((a, i) => a + clusterSize(i), 0);
        this.set({
          step: 4, zoom: 'chisinau', stage: live ? 2 : 3, packets: !live, compromised: n, owned: [T.dc, ...oth], cstage: 5,
          waves: [...this.state.waves, ...oth.map((dc, j) => ({ dc, start: live ? now + 1100 + j * 350 : done, root: -1, arcFrom: T.dc }))],
        });
        if (live) this.at(this.duration(4) - 1500, () => this.set({ stage: 3, packets: true }));
        break;
      }
      case 5: // line B looks cut
        this.set({ step: 5, zoom: 'national', stage: 4, packets: true, phase: 'fooled', fake: { [TARGET_LINE]: 0 } });
        break;
      case 6:
        if (s.mode === 'after') {
          // GridGuard sees only the telemetry (it is not told an attack exists) and the operator's request
          const g = warmGuard();
          const { snap } = liveSnapshot(20, [], true);
          const report = g.evaluate(snap);
          const decision = g.authorize({ open: TARGET_LINE }, snap, report);
          const v = (id: 'kcl' | 'wls' | 'lnr' | 'redundancy' | 'temporal'): Check => (report.checks.find((c) => c.id === id)!.ok ? 'pass' : 'fail');
          const all: SimState['checks'] = { balance: v('kcl'), neighbors: v('wls') === 'fail' || v('lnr') === 'fail' ? 'fail' : 'pass', curve: v('temporal'), pmu: v('redundancy') };
          this.set({ step: 6, zoom: 'national', guard: { report, decision } });
          if (!live) { this.set({ checks: all }); break; }
          (['balance', 'neighbors', 'curve', 'pmu'] as const).forEach((key, i) =>
            this.at(500 + i * 650, () => this.set({ checks: { ...this.state.checks, [key]: all[key] } })));
        } else {
          // the EMS trusts the false picture and opens the healthy line
          const out = [TARGET_LINE];
          this.set({ step: 6, zoom: 'national', out, flow: solve(new Set(out)), fake: {}, packets: false, phase: 'overload', freq: 50.01 });
        }
        break;
      case 7:
        if (s.mode === 'after' && !this.state.guard?.decision.approved) {
          this.set({ step: 7, zoom: 'national', phase: 'blocked', quarantined: true, packets: false, fake: {} });
        } else if (s.mode === 'after') {
          // GridGuard approved the request (e.g. every channel was faked): the line is opened like in Before mode
          const out = [TARGET_LINE];
          this.set({ step: 7, zoom: 'national', out, flow: solve(new Set(out)), fake: {}, phase: 'overload' });
          if (live) this.at(4000, () => this.cascade());
        } else if (live) {
          this.set({ step: 7 });
          this.cascade();
        } else {
          const end = this.cascadeEnd();
          this.set({ step: 7, zoom: 'national', ...end, phase: 'blackout', freq: 49.86, fake: {}, packets: false });
        }
        break;
    }
  }

  // the final state of the cascade, computed at once (for jumps)
  private cascadeEnd() {
    let out = [TARGET_LINE, OVERLOAD_LINE];
    const tripped = [OVERLOAD_LINE];
    let flow = solve(new Set(out));
    for (let k = 0; k < 4; k++) {
      const over = LINES.filter((l) => !out.includes(l.id) && loading(flow.flow[l.id], l) > 1.2).map((l) => l.id);
      if (!over.length) break;
      out = [...out, ...over];
      tripped.push(...over);
      flow = solve(new Set(out));
    }
    return { out, tripped, flow };
  }

  private cascade() {
    let out = [...new Set([...this.state.out, TARGET_LINE, OVERLOAD_LINE])];
    let tripped = [OVERLOAD_LINE];
    this.set({ phase: 'cascade', out, tripped, flow: solve(new Set(out)), freq: 49.92, zoom: 'national' });
    const round = (k: number) => this.at(2200 * k, () => {
      const f = this.state.flow;
      const over = LINES.filter((l) => !out.includes(l.id) && loading(f.flow[l.id], l) > 1.2).map((l) => l.id);
      if (!over.length || k > 3) return this.finish();
      out = [...out, ...over];
      tripped = [...tripped, ...over];
      const flow = solve(new Set(out));
      this.set({ out, tripped, flow, freq: flow.shed > 0 ? 49.41 : 49.85 });
      round(k + 1);
    });
    round(1);
  }

  private finish() {
    const f = this.state.flow;
    this.set({ phase: 'blackout', freq: f.shed > 0 ? 49.86 : 49.97 });
    this.at(1800, () => this.set({ freq: 49.97 }));
  }
}
