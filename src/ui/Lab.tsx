import { useState, type ReactNode } from 'react';
import { experiment, runScenario, DEFAULT_BENCH, KINDS, type BenchConfig, type Kind, type Row, type RunResult } from '../sim/testbench.ts';
import { DEFAULT_CONFIG } from '../guard/gridguard.ts';
import type { Lang } from '../i18n.ts';
import { lt, kindLabel, checkSummary, benchDecision } from './labText.ts';

// GridGuard Lab: configure the test bench, run every scenario with and without GridGuard, and inspect any
// single run step by step with the calculations behind each decision. Nothing here is precomputed.
const pct = (x: number | null) => (x === null ? '—' : `${(x * 100).toFixed(1)}%`);
const f1 = (x: number | null) => (x === null ? '—' : x.toFixed(1));

function Field({ label, hint, children, check = false }: { label: string; hint: string; children: ReactNode; check?: boolean }) {
  return (
    <div className="field">
      {check ? <label className="chk">{children} {label}</label> : <label>{label} {children}</label>}
      <small>{hint}</small>
    </div>
  );
}

export function Lab({ onClose, L }: { onClose: () => void; L: Lang }) {
  const [cfg, setCfg] = useState<BenchConfig>(DEFAULT_BENCH);
  const [seeds, setSeeds] = useState(15);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState<Kind | null>(null);
  const [insp, setInsp] = useState<{ kind: Kind; seed: number }>({ kind: 'stealth', seed: 1 });
  const [run, setRun] = useState<RunResult | null>(null);
  const [step, setStep] = useState<number | null>(null);

  const g = cfg.guard;
  const set = (patch: Partial<BenchConfig>) => setCfg({ ...cfg, ...patch });
  const setG = (patch: Partial<typeof g>) => setCfg({ ...cfg, guard: { ...g, ...patch } });

  const runAll = async () => {
    const out: Row[] = [];
    for (const k of KINDS) {
      setBusy(k);
      await new Promise((r) => setTimeout(r, 0)); // keep the page responsive between scenario families
      out.push(...experiment(cfg, seeds, [k]));
      setRows([...out]);
    }
    setBusy(null);
  };
  const inspect = () => { const r = runScenario(insp.kind, insp.seed, true, cfg); setRun(r); setStep(r.log.findIndex((l) => l.report && !l.report.ok)); };
  const log = run && step !== null && step >= 0 ? run.log[step] : null;
  const num = (v: number, step = 1, min = 0, max = 100, on: (x: number) => void) =>
    <input type="number" step={step} min={min} max={max} value={v} onChange={(e) => on(+e.target.value)} />;

  return (
    <div className="lab" role="dialog" aria-label={lt(L, 'title')}>
      <header>
        <div>
          <h2>{lt(L, 'title')}</h2>
          <p>{lt(L, 'sub')}</p>
        </div>
        <button className="ghost" onClick={onClose}>{lt(L, 'close')}</button>
      </header>

      <section className="labcfg">
        <h3 className="label">{lt(L, 'bench')}</h3>
        <Field label={lt(L, 'seeds')} hint={lt(L, 'seedsH')}>{num(seeds, 1, 3, 60, setSeeds)}</Field>
        <Field label={lt(L, 'steps')} hint={lt(L, 'stepsH')}>{num(cfg.steps, 1, 20, 90, (x) => set({ steps: x }))}</Field>
        <Field label={lt(L, 'noise')} hint={lt(L, 'noiseH')}>{num(cfg.noise, 0.25, 0.25, 5, (x) => set({ noise: x }))}</Field>
        <Field label={lt(L, 'vol')} hint={lt(L, 'volH')}>{num(+(cfg.demandVol * 100).toFixed(2), 0.1, 0, 3, (x) => set({ demandVol: x / 100 }))}</Field>
        <Field label={lt(L, 'ramp')} hint={lt(L, 'rampH')}>{num(cfg.rampSteps, 1, 2, 60, (x) => set({ rampSteps: x }))}</Field>
        <Field label={lt(L, 'cover')} hint={lt(L, 'coverH')}>{num(cfg.coverMW, 1, 0, 369, (x) => set({ coverMW: x }))}</Field>
        <Field check label={lt(L, 'pmu')} hint={lt(L, 'pmuH')}><input type="checkbox" checked={cfg.pmu} onChange={(e) => set({ pmu: e.target.checked })} /></Field>
        <Field check label={lt(L, 'far')} hint={lt(L, 'farH')}><input type="checkbox" checked={cfg.farEnds} onChange={(e) => set({ farEnds: e.target.checked })} /></Field>
        <h3 className="label">{lt(L, 'thresholds')}</h3>
        <Field label={lt(L, 'alpha')} hint={lt(L, 'alphaH')}>
          <select value={g.alpha} onChange={(e) => setG({ alpha: +e.target.value })}>{[0.01, 0.001, 0.0001].map((a) => <option key={a}>{a}</option>)}</select>
        </Field>
        <Field label={lt(L, 'k')} hint={lt(L, 'kH')}>{num(g.kNorm, 0.5, 2, 10, (x) => setG({ kNorm: x }))}</Field>
        <Field label={lt(L, 'kt')} hint={lt(L, 'ktH')}>{num(g.kTemporal, 0.5, 2, 15, (x) => setG({ kTemporal: x }))}</Field>
        <Field label={lt(L, 'eps')} hint={lt(L, 'epsH')}>{num(g.switchEps, 0.5, 0, 20, (x) => setG({ switchEps: x }))}</Field>
        <div className="labbtns">
          <button className="ghost primary" onClick={runAll} disabled={!!busy}>{busy ? `${lt(L, 'running')} ${kindLabel(L, busy)}…` : lt(L, 'run')}</button>
          <button className="ghost" onClick={() => { setCfg({ ...DEFAULT_BENCH, guard: DEFAULT_CONFIG }); setRows(null); }}>{lt(L, 'reset')}</button>
        </div>
      </section>

      <section className="labres">
        <h3 className="label">{lt(L, 'results', { n: seeds })}</h3>
        {!rows && <p className="dim">{lt(L, 'empty')}</p>}
        {rows && (
          <div className="tablewrap"><table>
            <thead><tr>
              <th>{lt(L, 'hScenario')}</th><th>{lt(L, 'hDetected')}</th><th>{lt(L, 'hLatency')}</th><th>{lt(L, 'hFalse')}</th>
              <th>{lt(L, 'hOverload')}<br />{lt(L, 'offOn')}</th><th>{lt(L, 'hUnserved')}<br />{lt(L, 'offOn')}</th><th>{lt(L, 'hBlocked')}</th><th>{lt(L, 'hLegit')}</th>
            </tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.kind}>
                <td>{kindLabel(L, r.kind)}</td><td>{pct(r.detectionRate)}</td><td>{f1(r.meanLatency)}</td><td>{pct(r.fpRate)}</td>
                <td className={r.overloadsOn < r.overloadsOff ? 'good' : r.overloadsOn > 0 ? 'bad' : ''}>{f1(r.overloadsOff)} → {f1(r.overloadsOn)}</td>
                <td className={r.unservedOn < r.unservedOff ? 'good' : r.unservedOn > 0 ? 'bad' : ''}>{r.unservedOff.toFixed(0)} → {r.unservedOn.toFixed(0)}</td>
                <td>{f1(r.blockedOn)}</td><td className={r.legitBlocked ? 'bad' : ''}>{r.legitBlocked}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}

        <h3 className="label">{lt(L, 'inspect')}</h3>
        <div className="labinsp">
          <select value={insp.kind} onChange={(e) => setInsp({ ...insp, kind: e.target.value as Kind })}>{KINDS.map((k) => <option key={k} value={k}>{kindLabel(L, k)}</option>)}</select>
          <label>{lt(L, 'seed')} <input type="number" min={1} value={insp.seed} onChange={(e) => setInsp({ ...insp, seed: +e.target.value })} /></label>
          <button className="ghost" onClick={inspect}>{lt(L, 'runOne')}</button>
        </div>
        {run && (
          <>
            <div className="timeline" role="list">
              {run.log.map((l) => (
                <button key={l.t} role="listitem" className={`tick ${l.report && !l.report.ok ? 'alarm' : ''} ${l.t === run.t0 ? 't0' : ''} ${l.request ? 'req' : ''} ${l.tripped.length ? 'trip' : ''} ${step === l.t ? 'on' : ''}`}
                  title={`min ${l.t}`} onClick={() => setStep(l.t)}>{l.t}</button>
              ))}
            </div>
            <p className="dim">{lt(L, 'legend', { t0: run.t0 })}</p>
          </>
        )}
        {log && (
          <div className="stepdetail">
            <div className="truthrep">
              <b>{lt(L, 'lineB', { t: log.t })}:</b> {lt(L, 'physical')} {log.truth['flow:VLC-CHI'].toFixed(1)} MW · {lt(L, 'reported')} {log.reported['flow:VLC-CHI'] === null ? lt(L, 'missing') : `${log.reported['flow:VLC-CHI']!.toFixed(1)} MW`}
              {log.request && <> · {lt(L, 'asks')} <b>{log.request}</b> → <b className={log.executed ? 'bad' : 'good'}>{benchDecision(L, log.decision)}</b></>}
              {log.unservedMW > 0 && <> · <span className="bad">{log.unservedMW.toFixed(0)} {lt(L, 'unserved')}</span></>}
            </div>
            {log.report && (
              <>
                <p className="dim">{lt(L, 'suspects')}: {log.report.suspects.length ? log.report.suspects.join(', ') : lt(L, 'none')}</p>
                {log.report.checks.map((c) => (
                  <div key={c.id} className="chk-detail">
                    <div className={c.ok ? '' : 'bad'}><b>{c.id.toUpperCase()}</b> {lt(L, c.ok ? 'ok' : 'anomaly')} · {checkSummary(L, c)}</div>
                    {c.rows.filter((r) => !r.ok).slice(0, 6).map((r) => (
                      <div key={r.what} className="calc">{lt(L, 'calc', { what: r.what, v: r.value.toFixed(1), e: r.expected.toFixed(1), r: r.residual.toFixed(1), s: r.sigma.toFixed(2), z: r.z.toFixed(1), lim: r.limit.toFixed(1) })}</div>
                    ))}
                  </div>
                ))}
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
