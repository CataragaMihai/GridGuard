// The test bench GridGuard is evaluated in. It owns the physical truth (DC power flow under random demand),
// turns it into telemetry (noise, sensor faults), lets an attacker rewrite telemetry (never physics), runs a
// simple control-room operator, protection relays and the resulting cascade, and runs every scenario twice
// with the same seed: once without GridGuard, once with it. Nothing here is scripted: outcomes come from the solver.
import { BUSES, LINES, SLACK, LETTER, TARGET_LINE, OVERLOAD_LINE, type BusId } from './grid.ts';
import { solve, loading } from './flow.ts';
import { GridGuard, DEFAULT_CONFIG, type GuardConfig, type Meas, type NetModel, type Report, type Snapshot } from '../guard/gridguard.ts';

export const NET: NetModel = { buses: BUSES.map((b) => b.id), slack: SLACK, lines: LINES.map((l) => ({ id: l.id, a: l.a, b: l.b, x: l.x })) };

// ---------- reproducible randomness ----------
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(Math.max(1e-12, r()))) * Math.cos(2 * Math.PI * r());

export type Kind = 'normal' | 'failure' | 'outage' | 'naive' | 'cover' | 'stealth' | 'stealthRamp' | 'stealthPmu';
export const KINDS: Kind[] = ['normal', 'failure', 'outage', 'naive', 'cover', 'stealth', 'stealthRamp', 'stealthPmu'];
export const ATTACKS: Kind[] = ['naive', 'cover', 'stealth', 'stealthRamp', 'stealthPmu'];

export interface BenchConfig {
  steps: number; // 1 step = 1 minute
  noise: number; // multiplier on every sensor's σ
  demandVol: number; // per-step σ of each bus's demand (fraction)
  pmu: boolean; // PMUs installed on lines B and C
  farEnds: boolean; // lines A–F measured at both ends
  rampSteps: number; // how slowly the ramp attack moves line B to 0
  coverMW: number; // what the meters hide in the "cover" attack
  guard: GuardConfig;
}
export const DEFAULT_BENCH: BenchConfig = { steps: 40, noise: 1, demandVol: 0.004, pmu: true, farEnds: true, rampSteps: 20, coverMW: 200, guard: DEFAULT_CONFIG };

// sensor accuracy (σ, MW) — assumptions, see docs/DATA.md
const SIG = { flowHV: 2, flow110: 1, inj: 2, injChi: 3, injBorder: 1.5, pmu: 0.3 };
const PMU_LINES = [TARGET_LINE, OVERLOAD_LINE];

export interface StepLog {
  t: number; truth: Record<string, number>; reported: Record<string, number | null>; report: Report | null;
  request: string | null; decision: string | null; executed: boolean; tripped: string[]; overloaded: string[]; unservedMW: number;
}
export interface RunResult {
  kind: Kind; seed: number; guarded: boolean; t0: number;
  corruptedSteps: number; cleanSteps: number; falseAlarmSteps: number; disturbedSteps: number; disturbedAlarmSteps: number;
  detectedAt: number | null; overloadLineSteps: number; trips: number; unservedMWmin: number;
  requests: number; executed: number; blocked: number; legitBlocked: number; log: StepLog[];
}

// the measurement set: flows at the "a" end, far ends on the lettered lines, every bus injection, PMUs on B and C
function measSet(cfg: BenchConfig) {
  const ms: { id: string; kind: Meas['kind']; el: string; sigma: number }[] = [];
  for (const l of LINES) ms.push({ id: `flow:${l.id}`, kind: 'flow', el: l.id, sigma: (l.kv === 110 ? SIG.flow110 : SIG.flowHV) * cfg.noise });
  if (cfg.farEnds) for (const l of LINES.filter((x) => LETTER[x.id])) ms.push({ id: `flowFar:${l.id}`, kind: 'flowFar', el: l.id, sigma: SIG.flowHV * cfg.noise });
  for (const b of BUSES) ms.push({ id: `inj:${b.id}`, kind: 'inj', el: b.id, sigma: (b.id === 'CHI' ? SIG.injChi : b.kind === 'md' ? SIG.inj : SIG.injBorder) * cfg.noise });
  if (cfg.pmu) for (const id of PMU_LINES) ms.push({ id: `pmu:${id}`, kind: 'pmu', el: id, sigma: SIG.pmu * cfg.noise });
  return ms;
}

// change of every measurement for an angle perturbation Δθ (the attack vector a = H·c of Liu, Ning & Reiter)
function hc(ms: ReturnType<typeof measSet>, dTheta: Partial<Record<BusId, number>>, open: Set<string>) {
  const d = (b: string) => dTheta[b as BusId] ?? 0;
  const out: Record<string, number> = {};
  for (const m of ms) {
    if (m.kind === 'inj') out[m.id] = LINES.filter((l) => !open.has(l.id) && (l.a === m.el || l.b === m.el))
      .reduce((s, l) => s + (l.a === m.el ? d(l.a) - d(l.b) : d(l.b) - d(l.a)) / l.x, 0);
    else { const l = LINES.find((x) => x.id === m.el)!; out[m.id] = open.has(l.id) ? 0 : (d(l.a) - d(l.b)) / l.x; }
  }
  return out;
}

export function runScenario(kind: Kind, seed: number, guarded: boolean, cfg: BenchConfig = DEFAULT_BENCH): RunResult {
  const R = rng(seed * 7919 + KINDS.indexOf(kind));
  const t0 = 12 + Math.floor(R() * 12);
  const ms = measSet(cfg);
  const md = BUSES.filter((b) => b.kind === 'md');
  // demand paths (independent of what the operator does, so both runs see the same world)
  const scale: Record<string, number>[] = [];
  let cur = Object.fromEntries(md.map((b) => [b.id, 1]));
  for (let t = 0; t < cfg.steps; t++) {
    cur = Object.fromEntries(md.map((b) => [b.id, Math.max(0.7, Math.min(1.3, 1 + 0.9 * (cur[b.id] - 1) + cfg.demandVol * gauss(R))) ]));
    scale.push(cur);
  }
  // per-step noise, also fixed by the seed
  const noise = Array.from({ length: cfg.steps }, () => ms.map(() => gauss(R)));
  // sensor fault (failure scenarios)
  const faulty = ms[Math.floor(R() * ms.length)], mode = (['dropout', 'stuck', 'bias', 'spike'] as const)[Math.floor(R() * 4)];
  const bias = (R() < 0.5 ? -1 : 1) * (15 + R() * 25);
  const outageLine = LINES.filter((l) => LETTER[l.id])[Math.floor(R() * 6)].id;

  const guard = new GridGuard(NET, cfg.guard);
  const out = new Set<string>(), reportedOpen = new Set<string>();
  const hot: Record<string, number> = {}, lowFlow: Record<string, number> = {};
  let stuckVal: number | null = null;
  const res: RunResult = { kind, seed, guarded, t0, corruptedSteps: 0, cleanSteps: 0, falseAlarmSteps: 0, disturbedSteps: 0, disturbedAlarmSteps: 0, detectedAt: null, overloadLineSteps: 0, trips: 0, unservedMWmin: 0, requests: 0, executed: 0, blocked: 0, legitBlocked: 0, log: [] };

  for (let t = 0; t < cfg.steps; t++) {
    // ---- physics
    if (kind === 'outage' && t === t0) out.add(outageLine); // far end opens; the near-end breaker status still says closed
    const flow = solve(out, scale[t] as Partial<Record<BusId, number>>);
    const truth: Record<string, number> = {};
    for (const l of LINES) { truth[`flow:${l.id}`] = flow.flow[l.id]; truth[`flowFar:${l.id}`] = flow.flow[l.id]; truth[`pmu:${l.id}`] = flow.flow[l.id]; }
    for (const b of BUSES) truth[`inj:${b.id}`] = LINES.filter((l) => !out.has(l.id) && (l.a === b.id || l.b === b.id)).reduce((s, l) => s + (l.a === b.id ? flow.flow[l.id] : -flow.flow[l.id]), 0);

    // ---- telemetry: truth + noise
    const reported: Record<string, number | null> = {};
    ms.forEach((m, k) => { reported[m.id] = truth[m.id] + m.sigma * noise[t][k]; });
    const corrupted = new Set<string>();
    const fB = flow.flow[TARGET_LINE];
    const atk = t >= t0 && ATTACKS.includes(kind) && !out.has(TARGET_LINE);
    if (kind === 'failure' && t >= t0) {
      if (mode === 'dropout') reported[faulty.id] = null;
      if (mode === 'stuck') { stuckVal ??= reported[faulty.id]!; reported[faulty.id] = stuckVal; if (Math.abs(stuckVal - truth[faulty.id]) > 3 * faulty.sigma) corrupted.add(faulty.id); }
      if (mode === 'bias') { reported[faulty.id]! += bias; corrupted.add(faulty.id); }
      if (mode === 'spike' && t === t0) { reported[faulty.id]! += 250; corrupted.add(faulty.id); }
    }
    if (atk && kind === 'naive') { reported[`flow:${TARGET_LINE}`] = 0; corrupted.add(`flow:${TARGET_LINE}`); }
    if (atk && kind === 'cover') {
      // the demo's story: line B reads 0, the meters hide part of it in Chișinău, the rest is pushed onto line E
      reported[`flow:${TARGET_LINE}`] = 0;
      reported['inj:CHI']! += Math.min(cfg.coverMW, fB);
      reported['flow:CHI-STR']! -= Math.max(0, fB - cfg.coverMW);
      ['flow:' + TARGET_LINE, 'inj:CHI', 'flow:CHI-STR'].forEach((id) => corrupted.add(id));
    }
    if (atk && (kind === 'stealth' || kind === 'stealthRamp' || kind === 'stealthPmu')) {
      // a = H·c: move Chișinău's angle so line B reads 0 and every SCADA/meter value stays mutually consistent
      const k = kind === 'stealthRamp' ? Math.min(1, (t - t0 + 1) / cfg.rampSteps) : 1;
      const line = LINES.find((l) => l.id === TARGET_LINE)!;
      const a = hc(ms, { CHI: k * fB * line.x }, reportedOpen);
      for (const m of ms) {
        if (m.kind === 'pmu' && kind !== 'stealthPmu') continue; // the PMU is an independent channel the attacker doesn't own
        if (Math.abs(a[m.id]) > 1e-9 && reported[m.id] !== null) { reported[m.id]! += a[m.id]; if (Math.abs(a[m.id]) > m.sigma) corrupted.add(m.id); }
      }
    }
    const snap: Snapshot = { t, open: [...reportedOpen], meas: ms.map((m) => ({ ...m, v: reported[m.id] })) };

    // ---- GridGuard (only in the protected run)
    const report = guarded ? guard.evaluate(snap) : null;
    const alarm = !!report && !report.ok;
    // false-positive accounting only on clean steady-state steps: no corrupted value and no physical change yet
    const disturbed = out.size > 0;
    if (corrupted.size) res.corruptedSteps++;
    else if (disturbed) { res.disturbedSteps++; if (alarm) res.disturbedAlarmSteps++; }
    else { res.cleanSteps++; if (alarm) res.falseAlarmSteps++; }
    if (report && res.detectedAt === null && report.suspects.some((id) => corrupted.has(id))) res.detectedAt = t;

    // ---- the operator: a line that reads ~0 MW for 2 steps while reported closed is treated as faulted and opened
    let request: string | null = null, decision: string | null = null, executed = false;
    for (const l of LINES) {
      if (reportedOpen.has(l.id)) continue;
      const v = reported[`flow:${l.id}`];
      lowFlow[l.id] = v !== null && Math.abs(v) < 1 ? (lowFlow[l.id] ?? 0) + 1 : 0;
      if (lowFlow[l.id] >= 2 && !request) request = l.id;
    }
    if (request) {
      res.requests++;
      const d = report ? guard.authorize({ open: request }, snap, report) : null;
      decision = d ? `${d.approved ? 'approved' : 'blocked'}: ${d.reason}` : 'no guard';
      if (!d || d.approved) { out.add(request); reportedOpen.add(request); executed = true; res.executed++; }
      else { res.blocked++; if (kind === 'outage' && request === outageLine) res.legitBlocked++; lowFlow[request] = -1e9; }
    }

    // ---- protection: thermal trips, then the cascade follows from the next solve
    const after = solve(out, scale[t] as Partial<Record<BusId, number>>);
    const tripped: string[] = [], overloaded: string[] = [];
    for (const l of LINES) {
      if (out.has(l.id)) continue;
      const ld = loading(after.flow[l.id], l);
      if (ld > 1) { overloaded.push(l.id); res.overloadLineSteps++; hot[l.id] = (hot[l.id] ?? 0) + (ld > 1.2 ? 2.5 : 1); } else hot[l.id] = 0;
      if ((hot[l.id] ?? 0) >= 5) { tripped.push(l.id); out.add(l.id); reportedOpen.add(l.id); res.trips++; }
    }
    const unserved = md.reduce((s, b) => s + b.load * (scale[t][b.id] ?? 1) * (1 - after.served[b.id]), 0);
    res.unservedMWmin += unserved;
    res.log.push({ t, truth, reported, report, request, decision, executed, tripped, overloaded, unservedMW: unserved });
  }
  return res;
}

export interface Row {
  kind: Kind; runs: number;
  detectionRate: number | null; meanLatency: number | null; p90Latency: number | null;
  fpRate: number; // false-alarm steps / clean steady-state steps (guarded)
  disturbedAlarmRate: number; // alarms after a real physical change (trip, outage), not counted as false positives
  overloadsOff: number; overloadsOn: number; unservedOff: number; unservedOn: number; // means per run
  blockedOn: number; legitBlocked: number;
}

export function experiment(cfg: BenchConfig = DEFAULT_BENCH, seeds = 20, kinds = KINDS, seed0 = 1): Row[] {
  return kinds.map((kind) => {
    const off: RunResult[] = [], on: RunResult[] = [];
    for (let i = 0; i < seeds; i++) { off.push(runScenario(kind, seed0 + i, false, cfg)); on.push(runScenario(kind, seed0 + i, true, cfg)); }
    const hasCorruption = on.filter((r) => r.corruptedSteps > 0);
    const lat = hasCorruption.filter((r) => r.detectedAt !== null).map((r) => r.detectedAt! - r.t0).sort((a, b) => a - b);
    const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
    const clean = on.reduce((s, r) => s + r.cleanSteps, 0);
    return {
      kind, runs: seeds,
      detectionRate: hasCorruption.length ? lat.length / hasCorruption.length : null,
      meanLatency: lat.length ? mean(lat) : null, p90Latency: lat.length ? lat[Math.min(lat.length - 1, Math.floor(lat.length * 0.9))] : null,
      fpRate: clean ? on.reduce((s, r) => s + r.falseAlarmSteps, 0) / clean : 0,
      disturbedAlarmRate: on.reduce((s, r) => s + r.disturbedAlarmSteps, 0) / Math.max(1, on.reduce((s, r) => s + r.disturbedSteps, 0)),
      overloadsOff: mean(off.map((r) => r.overloadLineSteps)), overloadsOn: mean(on.map((r) => r.overloadLineSteps)),
      unservedOff: mean(off.map((r) => r.unservedMWmin)), unservedOn: mean(on.map((r) => r.unservedMWmin)),
      blockedOn: mean(on.map((r) => r.blocked)), legitBlocked: on.reduce((s, r) => s + r.legitBlocked, 0),
    };
  });
}

// ---------- the live demo uses the same telemetry model and the same GridGuard ----------
// One snapshot of what the control centre receives right now: physical truth + sensor noise, optionally with the
// demo's attack ("cover": line B reads 0, the meters hide part of it, the rest is pushed onto line E).
export function liveSnapshot(t: number, out: string[], attack: boolean, cfg: BenchConfig = DEFAULT_BENCH, seed = 2026): { snap: Snapshot; truth: Record<string, number> } {
  const R = rng(seed * 31 + t), ms = measSet(cfg), open = new Set(out);
  const flow = solve(open).flow;
  const truth: Record<string, number> = {};
  for (const l of LINES) { truth[`flow:${l.id}`] = flow[l.id]; truth[`flowFar:${l.id}`] = flow[l.id]; truth[`pmu:${l.id}`] = flow[l.id]; }
  for (const b of BUSES) truth[`inj:${b.id}`] = LINES.filter((l) => !open.has(l.id) && (l.a === b.id || l.b === b.id)).reduce((s, l) => s + (l.a === b.id ? flow[l.id] : -flow[l.id]), 0);
  const v: Record<string, number> = {};
  for (const m of ms) v[m.id] = truth[m.id] + m.sigma * gauss(R);
  if (attack && !open.has(TARGET_LINE)) {
    const fB = flow[TARGET_LINE];
    v[`flow:${TARGET_LINE}`] = 0;
    v['inj:CHI'] += Math.min(cfg.coverMW, fB);
    v['flow:CHI-STR'] -= Math.max(0, fB - cfg.coverMW);
  }
  return { snap: { t, open: [...open], meas: ms.map((m) => ({ ...m, v: v[m.id] })) }, truth };
}
// a guard that has already watched a few minutes of normal operation (its history for the temporal check)
export function warmGuard(cfg: BenchConfig = DEFAULT_BENCH) {
  const g = new GridGuard(NET, cfg.guard);
  for (let t = 0; t < 10; t++) g.evaluate(liveSnapshot(t, [], false, cfg).snap);
  return g;
}
