// The physics guard, as two versions: v0 is what the demo shows; v1 is the hardened one from the red-team rounds
// (REDTEAM.md). Both judge one snapshot of what the dispatcher receives against the DC power-flow model.
import { BUSES, LINES, SLACK, type BusId } from './grid.ts';
import { solve } from './flow.ts';

// One measured value, as it arrives at the control centre. `signed`: carries a valid signature from a
// hardware-protected key in that substation (only meaningful for v1's protected set).
export interface Reading { v: number; signed?: boolean }
export interface Snapshot {
  flow: Record<string, Reading>; // line flow, MW, positive a → b (RTU at the "a" end)
  flowFar?: Record<string, Reading>; // same line measured at the "b" end (v1: two-ended lines)
  open: Record<string, Reading>; // breaker status: v = 1 means the line is reported open
  load: Partial<Record<BusId, Reading>>; // bus load; Chișinău's comes from the smart meters
  pmu: Record<string, Reading>; // independent GPS-timed flow measurement (PMU)
  pmuAngle?: Record<string, Reading>; // v1: angle difference across the line, measured by PMUs at both ends
}
export interface Verdict { check: string; ok: boolean; detail: string }

const TOL = 8; // MW: metering noise + losses the checks tolerate
const SIGMA: Partial<Record<BusId, number>> = { CHI: 48 }; // σ of the 01:00 load from the (illustrative) history
const FORECAST = Object.fromEntries(BUSES.map((b) => [b.id, b.load])) as Record<BusId, number>;
export const PROTECTED = ['VLC-CHI', 'CERS-CHI']; // v1: the basic measurement set that is signed in hardware

const reportedOpen = (s: Snapshot) => new Set(Object.entries(s.open).filter(([, r]) => r.v === 1).map(([id]) => id));
const loadOf = (s: Snapshot, b: BusId) => s.load[b]?.v ?? FORECAST[b];

// v0: the guard in the demo.
export function guardV0(s: Snapshot, target = 'VLC-CHI'): Verdict[] {
  const out: Verdict[] = [];
  // 1. energy balance at every bus: what flows out must equal what the bus injects
  let worst = { bus: '', gap: 0 };
  for (const b of BUSES) {
    if (b.id === SLACK) continue; // the import point: its injection is the border meter itself
    const inj = b.gen - loadOf(s, b.id);
    const net = LINES.reduce((a, l) => a + (l.a === b.id ? s.flow[l.id].v : l.b === b.id ? -s.flow[l.id].v : 0), 0);
    if (Math.abs(net - inj) > Math.abs(worst.gap)) worst = { bus: b.id, gap: net - inj };
  }
  out.push({ check: 'balance', ok: Math.abs(worst.gap) <= TOL, detail: `worst ${worst.bus} Δ${worst.gap.toFixed(0)} MW` });
  // 2. neighbour consistency: the reported flows must be what physics gives for the reported topology and loads
  const scale = Object.fromEntries(BUSES.map((b) => [b.id, b.load ? loadOf(s, b.id) / b.load : 1])) as Record<BusId, number>;
  const model = solve(reportedOpen(s), scale).flow;
  const dev = Math.max(...LINES.map((l) => Math.abs(model[l.id] - s.flow[l.id].v)));
  out.push({ check: 'neighbours', ok: dev <= TOL, detail: `max line deviation ${dev.toFixed(0)} MW` });
  // 3. consumption curve (also catches impossible values: a negative city load)
  const z = Math.max(...BUSES.map((b) => {
    const l = loadOf(s, b.id);
    return l < 0 ? Infinity : Math.abs(l - FORECAST[b.id]) / (SIGMA[b.id] ?? 15);
  }));
  out.push({ check: 'curve', ok: z <= 4, detail: z === Infinity ? 'negative load' : `max ${z.toFixed(1)}σ` });
  // 4. PMU on the line the dispatcher is about to act on
  const pmu = s.pmu[target];
  out.push({ check: 'pmu', ok: !pmu || Math.abs(pmu.v - s.flow[target].v) <= TOL, detail: pmu ? `PMU ${pmu.v.toFixed(0)} vs RTU ${s.flow[target].v.toFixed(0)} MW` : 'no PMU' });
  return out;
}

// v1: v0 plus what the red team forced (see REDTEAM.md).
export function guardV1(s: Snapshot, target = 'VLC-CHI', x: Record<string, number> = {}): Verdict[] {
  const out = guardV0(s, target);
  // 5. the protected set must carry valid hardware signatures (flows and breaker status)
  const unsigned = PROTECTED.filter((id) => !s.flow[id].signed || !s.open[id]?.signed);
  out.push({ check: 'signatures', ok: unsigned.length === 0, detail: unsigned.length ? `unsigned: ${unsigned.join(', ')}` : 'protected set signed' });
  // 6. both ends of each protected line must agree (two substations, two independent keys)
  const ends = PROTECTED.filter((id) => s.flowFar?.[id] && Math.abs(s.flowFar[id].v - s.flow[id].v) > TOL);
  out.push({ check: 'two-ended', ok: ends.length === 0, detail: ends.length ? `ends disagree on ${ends.join(', ')}` : 'ends agree' });
  // 7. PMU physics: flow = Δθ / x. Shifting both PMUs' clocks (GPS spoofing) moves both angles and keeps Δθ
  const ang = s.pmuAngle?.[target], xl = x[target];
  if (ang && xl) {
    const implied = ang.v / xl;
    out.push({ check: 'pmu-angle', ok: Math.abs(implied - s.pmu[target].v) <= TOL, detail: `Δθ implies ${implied.toFixed(0)} MW, PMU says ${s.pmu[target].v.toFixed(0)}` });
  }
  return out;
}

// v1's rule for irreversible actions: open a line only if two independent, authenticated sources agree it is dead.
export function mayOpen(s: Snapshot, target = 'VLC-CHI') {
  const rtu = s.flow[target], pmu = s.pmu[target];
  return !!(rtu?.signed && pmu && Math.abs(rtu.v) <= TOL && Math.abs(pmu.v) <= TOL && (s.flowFar?.[target]?.v ?? 0) <= TOL);
}

export const passed = (v: Verdict[]) => v.every((c) => c.ok);
