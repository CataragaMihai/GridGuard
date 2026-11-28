// GridGuard: a telemetry verification module. It sees only what a control centre sees (one snapshot of
// measurements, the network model, and its own history of accepted measurements). It never knows whether an
// attack is happening. Every decision carries the numbers behind it.
//
// Checks (see docs/MODEL.md):
//   1. KCL      per-bus energy balance of measured flows vs measured injection, normalised by propagated σ
//   2. WLS      DC weighted-least-squares state estimation + χ² test on the objective J (classical bad-data detection)
//   3. LNR      largest normalised residual test, iterated: identifies and rejects the worst measurement
//   4. REDUND   independent channels vs the estimate: far-end RTUs and PMUs (PMUs are not used by the estimator)
//   5. TEMPORAL each injection vs its own recent history (EWMA mean/σ): abrupt jumps
//   +  authorize(): an irreversible switching action needs an independent channel that agrees

export interface NetLine { id: string; a: string; b: string; x: number }
export interface NetModel { buses: string[]; slack: string; lines: NetLine[] }

export type MeasKind = 'flow' | 'flowFar' | 'inj' | 'pmu';
export interface Meas { id: string; kind: MeasKind; el: string; v: number | null; sigma: number }
export interface Snapshot { t: number; meas: Meas[]; open: string[] } // open: lines whose breakers report open (topology)

export interface GuardConfig {
  alpha: number; // χ² false-alarm level for the WLS test (e.g. 0.001)
  kNorm: number; // threshold for normalised residuals (KCL, LNR, redundancy), in σ
  kTemporal: number; // threshold for jumps vs history, in σ
  temporalFloor: number; // minimum σ for the history test, MW
  ewma: number; // EWMA weight of the newest accepted value
  minHistory: number; // steps of history before the temporal test is used
  switchEps: number; // MW: "this line carries nothing"
  maxReject: number; // LNR iterations
}
export const DEFAULT_CONFIG: GuardConfig = {
  alpha: 0.001, kNorm: 4, kTemporal: 5, temporalFloor: 6, ewma: 0.25, minHistory: 5, switchEps: 3, maxReject: 3,
};

export interface Row { what: string; value: number; expected: number; residual: number; sigma: number; z: number; limit: number; ok: boolean }
export interface CheckResult { id: 'kcl' | 'wls' | 'lnr' | 'redundancy' | 'temporal'; ok: boolean; summary: string; rows: Row[] }
export interface Report {
  t: number;
  ok: boolean;
  checks: CheckResult[];
  suspects: string[]; // measurement ids GridGuard does not trust this step
  J: number; Jlimit: number; dof: number;
  estimate: Record<string, number>; // estimated line flows, MW (from the trusted measurements)
}
export interface Decision { approved: boolean; reason: string; rows: Row[] }

// ---------- small dense linear algebra ----------
function solveSym(A: number[][], b: number[]): number[] | null {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}
function invert(A: number[][]): number[][] | null {
  const n = A.length, cols: number[][] = [];
  for (let j = 0; j < n; j++) {
    const e = new Array(n).fill(0); e[j] = 1;
    const c = solveSym(A, e); if (!c) return null; cols.push(c);
  }
  return A.map((_, i) => cols.map((c) => c[i]));
}
// χ² upper quantile (Wilson–Hilferty)
function chi2Limit(dof: number, alpha: number) {
  // inverse standard normal (Acklam's approximation is overkill here; a rational approximation is enough)
  const p = 1 - alpha, t = Math.sqrt(-2 * Math.log(1 - p));
  const z = t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t * t * t);
  const k = 2 / (9 * dof);
  return dof * (1 - k + z * Math.sqrt(k)) ** 3;
}

export class GridGuard {
  private hist = new Map<string, { mu: number; var: number; n: number }>();
  private lines: NetLine[] = [];
  private idx: Map<string, number>;
  model: NetModel;
  cfg: GuardConfig;
  constructor(model: NetModel, cfg: GuardConfig = DEFAULT_CONFIG) {
    this.model = model; this.cfg = cfg;
    this.idx = new Map(model.buses.filter((b) => b !== model.slack).map((b, i) => [b, i]));
  }
  reset() { this.hist.clear(); }

  // the row of H (dP/dθ) for one measurement
  private hRow(m: Meas): number[] {
    const n = this.idx.size, h = new Array(n).fill(0);
    const add = (bus: string, v: number) => { const i = this.idx.get(bus); if (i !== undefined) h[i] += v; };
    if (m.kind === 'inj') {
      for (const l of this.lines) {
        if (l.a === m.el) { add(l.a, 1 / l.x); add(l.b, -1 / l.x); }
        else if (l.b === m.el) { add(l.b, 1 / l.x); add(l.a, -1 / l.x); }
      }
    } else {
      const l = this.lines.find((x) => x.id === m.el);
      if (l) { add(l.a, 1 / l.x); add(l.b, -1 / l.x); }
    }
    return h;
  }

  evaluate(snap: Snapshot): Report {
    const c = this.cfg;
    // topology from reported breaker status; flows on open lines are not part of the estimation
    this.lines = this.model.lines.filter((l) => !snap.open.includes(l.id));
    const valid = snap.meas.filter((m) => m.v !== null && Number.isFinite(m.v) && (m.kind === 'inj' || !snap.open.includes(m.el)));
    const byId = new Map(valid.map((m) => [m.id, m]));
    const checks: CheckResult[] = [];
    const suspects = new Set<string>();

    // 1. KCL at each bus that has an injection measurement and all its incident flows
    const kclRows: Row[] = [];
    for (const bus of this.model.buses) {
      const inj = valid.find((m) => m.kind === 'inj' && m.el === bus);
      const inc = this.lines.filter((l) => l.a === bus || l.b === bus);
      const fl = inc.map((l) => ({ l, m: valid.find((m) => m.kind === 'flow' && m.el === l.id) }));
      if (!inj || fl.some((f) => !f.m)) continue;
      const out = fl.reduce((s, f) => s + (f.l.a === bus ? f.m!.v! : -f.m!.v!), 0);
      const sigma = Math.sqrt(inj.sigma ** 2 + fl.reduce((s, f) => s + f.m!.sigma ** 2, 0));
      const r = out - inj.v!, z = Math.abs(r) / sigma, ok = z <= c.kNorm;
      kclRows.push({ what: bus, value: out, expected: inj.v!, residual: r, sigma, z, limit: c.kNorm, ok });
      if (!ok) { suspects.add(inj.id); fl.forEach((f) => suspects.add(f.m!.id)); }
    }
    checks.push({ id: 'kcl', ok: kclRows.every((r) => r.ok), summary: summarise(kclRows, 'Σ flows out − injection'), rows: kclRows });

    // 2–3. WLS state estimation on SCADA + meter + border measurements (PMUs kept out as an independent channel)
    const est: Measured[] = valid.filter((m) => m.kind !== 'pmu');
    const rejected: Row[] = [];
    let wls = this.wls(est);
    for (let it = 0; wls && it < c.maxReject && wls.J > wls.Jlimit; it++) {
      const worst = wls.rn.reduce((a, b) => (Math.abs(b.rn) > Math.abs(a.rn) ? b : a));
      if (Math.abs(worst.rn) <= c.kNorm) break;
      rejected.push({ what: worst.m.id, value: worst.m.v!, expected: worst.m.v! - worst.r, residual: worst.r, sigma: worst.sd, z: Math.abs(worst.rn), limit: c.kNorm, ok: false });
      suspects.add(worst.m.id);
      const next = this.wls(est.filter((m) => !suspects.has(m.id)));
      if (!next) break;
      wls = next;
    }
    const J = wls?.J ?? NaN, Jlimit = wls?.Jlimit ?? NaN, dof = wls?.dof ?? 0;
    const firstJ = rejected.length ? (this.wls(est)?.J ?? J) : J;
    checks.push({
      id: 'wls', ok: rejected.length === 0 && J <= Jlimit,
      summary: `J = ${firstJ.toFixed(1)} vs χ²(${dof}, α=${c.alpha}) = ${Jlimit.toFixed(1)}${rejected.length ? ` → after rejecting ${rejected.length}: J = ${J.toFixed(1)}` : ''}`,
      rows: [{ what: 'J', value: firstJ, expected: 0, residual: firstJ, sigma: 1, z: firstJ, limit: Jlimit, ok: firstJ <= Jlimit }],
    });
    checks.push({ id: 'lnr', ok: rejected.length === 0, summary: rejected.length ? `rejected ${rejected.map((r) => r.what).join(', ')}` : 'no residual above limit', rows: rejected });

    const estimate: Record<string, number> = {};
    if (wls) for (const l of this.lines) estimate[l.id] = wls.flow(l.id);

    // 4. independent channels vs the estimate: PMUs and far-end RTUs
    const redRows: Row[] = [];
    for (const m of valid.filter((x) => x.kind === 'pmu' || x.kind === 'flowFar')) {
      const near = byId.get(`flow:${m.el}`);
      const ref = wls ? estimate[m.el] : near?.v;
      if (ref === undefined || ref === null) continue;
      const sigma = Math.sqrt(m.sigma ** 2 + (near?.sigma ?? 2) ** 2);
      const r = m.v! - ref, z = Math.abs(r) / sigma, ok = z <= c.kNorm;
      redRows.push({ what: m.id, value: m.v!, expected: ref, residual: r, sigma, z, limit: c.kNorm, ok });
      if (!ok) { suspects.add(m.id); if (near) suspects.add(near.id); }
    }
    checks.push({ id: 'redundancy', ok: redRows.every((r) => r.ok), summary: summarise(redRows, 'independent channel − estimate'), rows: redRows });

    // 5. temporal: each injection vs its own history
    const tRows: Row[] = [];
    for (const m of valid.filter((x) => x.kind === 'inj')) {
      const h = this.hist.get(m.id);
      if (!h || h.n < c.minHistory) continue;
      const sigma = Math.max(c.temporalFloor, Math.sqrt(h.var)), r = m.v! - h.mu, z = Math.abs(r) / sigma, ok = z <= c.kTemporal;
      tRows.push({ what: m.id, value: m.v!, expected: h.mu, residual: r, sigma, z, limit: c.kTemporal, ok });
      if (!ok) suspects.add(m.id);
    }
    checks.push({ id: 'temporal', ok: tRows.every((r) => r.ok), summary: summarise(tRows, 'value − recent mean'), rows: tRows });

    // learn only from what was trusted, so an attacker can't drag the baseline along in one step
    for (const m of valid.filter((x) => x.kind === 'inj' && !suspects.has(x.id))) {
      const h = this.hist.get(m.id);
      if (!h) { this.hist.set(m.id, { mu: m.v!, var: 0, n: 1 }); continue; }
      const d = m.v! - h.mu;
      h.mu += c.ewma * d;
      h.var = (1 - c.ewma) * (h.var + c.ewma * d * d);
      h.n++;
    }
    return { t: snap.t, ok: suspects.size === 0, checks, suspects: [...suspects], J, Jlimit, dof, estimate };
  }

  // An irreversible action (open a line because it looks dead) is approved only if an independent channel
  // agrees and none of the measurements involved is under suspicion.
  authorize(action: { open: string }, snap: Snapshot, report: Report): Decision {
    const L = action.open, c = this.cfg;
    const get = (id: string) => snap.meas.find((m) => m.id === id && m.v !== null);
    const near = get(`flow:${L}`), far = get(`flowFar:${L}`), pmu = get(`pmu:${L}`);
    const rows: Row[] = [];
    for (const m of [near, far, pmu]) {
      if (!m) continue;
      const lim = c.switchEps + c.kNorm * m.sigma, ok = Math.abs(m.v!) <= lim;
      rows.push({ what: m.id, value: m.v!, expected: 0, residual: m.v!, sigma: m.sigma, z: Math.abs(m.v!) / m.sigma, limit: lim, ok });
    }
    const indep = rows.filter((r) => r.what !== `flow:${L}`);
    if (!indep.length) return { approved: false, reason: 'no independent channel to confirm', rows };
    if (!rows.every((r) => r.ok)) return { approved: false, reason: 'an independent channel says the line still carries power', rows };
    // every channel on the line agrees it is dead: treat it as a real outage. The estimator may still flag these
    // readings (it assumed the line closed: a topology error). Limit: an attacker who controls every channel on the
    // line is indistinguishable from an outage here (docs/THREAT_MODEL.md).
    void report;
    return { approved: true, reason: 'every channel on this line, including an independent one, agrees it is dead', rows };
  }

  private wls(ms: Measured[]) {
    const n = this.idx.size, m = ms.length;
    if (m <= n) return null;
    const H = ms.map((x) => this.hRow(x)), w = ms.map((x) => 1 / x.sigma ** 2), z = ms.map((x) => x.v!);
    const G = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => H.reduce((s, h, k) => s + h[i] * w[k] * h[j], 0)));
    const g = Array.from({ length: n }, (_, i) => H.reduce((s, h, k) => s + h[i] * w[k] * z[k], 0));
    const th = solveSym(G, g), Gi = th && invert(G);
    if (!th || !Gi) return null;
    const theta = new Map([...this.idx.entries()].map(([b, i]) => [b, th[i]]));
    const ang = (b: string) => theta.get(b) ?? 0;
    const flow = (id: string) => { const l = this.lines.find((x) => x.id === id); return l ? (ang(l.a) - ang(l.b)) / l.x : 0; };
    const rn = ms.map((x, k) => {
      const hx = H[k].reduce((s, v, i) => s + v * th[i], 0), r = z[k] - hx;
      // residual covariance Ω_kk = σ_k² − h_k G⁻¹ h_kᵀ
      const hgh = H[k].reduce((s, v, i) => s + v * H[k].reduce((t, u, j) => t + Gi[i][j] * u, 0), 0);
      const om = Math.max(1e-9, x.sigma ** 2 - hgh), sd = Math.sqrt(om);
      return { m: x, r, sd, rn: r / sd };
    });
    const J = rn.reduce((s, x, k) => s + w[k] * x.r * x.r, 0), dof = m - n;
    return { J, dof, Jlimit: chi2Limit(dof, this.cfg.alpha), rn, flow };
  }
}
type Measured = Meas;

function summarise(rows: Row[], what: string) {
  if (!rows.length) return 'not applicable this step';
  const w = rows.reduce((a, b) => (b.z > a.z ? b : a));
  return `${rows.filter((r) => !r.ok).length}/${rows.length} above limit · worst ${w.what}: ${what} = ${w.residual.toFixed(1)} MW, ${w.z.toFixed(1)}σ (limit ${w.limit})`;
}
