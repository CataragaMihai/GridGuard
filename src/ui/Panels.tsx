import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import type { Engine, SimState, LogLine } from '../sim/engine.ts';
import { METER_LIE } from '../sim/engine.ts';
import { LINES, BUSES, busById } from '../sim/grid.ts';
import { HOMES_PER_MW, PEOPLE_PER_HOME } from '../geo/places.ts';
import { METERS_PER_SQUARE } from '../sim/meters.ts';
import { t, fmt, type Lang } from '../i18n.ts';
import { checkSummary, decisionText } from './labText.ts';
import { Ico, PAUSE, PLAY } from './Cluster.tsx';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Frequency eases toward the engine's target, plus a tiny live jitter while the grid is calm.
export function useHz(target: number, calm: boolean) {
  const [v, setV] = useState(target);
  const cur = useRef(target);
  const [jit, setJit] = useState(0);
  useEffect(() => {
    if (!calm || reduced()) { setJit(0); return; }
    const id = window.setInterval(() => setJit((Math.random() - 0.5) * 0.016), 1400);
    return () => clearInterval(id);
  }, [calm]);
  useEffect(() => {
    const goal = target + jit;
    if (reduced()) { cur.current = goal; setV(goal); return; }
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(64, now - last); last = now;
      cur.current += (goal - cur.current) * (1 - Math.exp(-dt / 420));
      setV(cur.current);
      if (Math.abs(goal - cur.current) > 0.0015) raf = requestAnimationFrame(tick);
      else setV(goal);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, jit]);
  return v;
}

// A clock that starts at Moldelectrica's snapshot time and ticks for real.
export function useClock() {
  const [s, setS] = useState(0);
  useEffect(() => { const id = window.setInterval(() => setS((x) => x + 1), 1000); return () => clearInterval(id); }, []);
  const total = 3600 + 10 + s;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(total / 3600) % 24)}:${p(Math.floor(total / 60) % 60)}:${p(total % 60)}`;
}

export function numbers(s: SimState) {
  const injected = Object.keys(s.fake).length > 0;
  const md = BUSES.filter((b) => b.kind === 'md');
  const served = md.reduce((a, b) => a + b.load * s.flow.served[b.id], 0);
  const shed = 646.3 - served;
  const mdua = -LINES.filter((l) => busById[l.b].kind === 'ua').reduce((a, l) => a + s.flow.flow[l.id], 0);
  return {
    consumption: served - (injected ? METER_LIE : 0),
    injected, generation: 315.1, mdro: s.flow.slack, mdua, sold: s.flow.slack + mdua, shed,
    homesDark: Math.round((shed * HOMES_PER_MW) / 1000) * 1000,
    homesLit: Math.round((served * HOMES_PER_MW) / 1000) * 1000,
  };
}

export const pulseOf = (f: number) => (f >= 49.95 ? 'stable' : f >= 49.6 ? 'stress' : 'critical');

export function Impact({ s }: { s: SimState }) {
  const L = s.lang;
  const hz = useHz(s.freq, s.phase === 'idle' || s.phase === 'blocked');
  const n = numbers(s);
  const pulse = pulseOf(hz); // follows the number on screen
  return (
    <section className="cell impact" aria-labelledby="imp-h">
      <div className="cellhead">
        <h2 id="imp-h" className="label" style={{ margin: 0 }}>{t(L, 'pulse')}</h2>
        <span className={`pulse ${pulse}`}><i />{t(L, pulse)}</span>
      </div>
      <div className={`hz ${pulse !== 'stable' ? 'alert' : ''}`} aria-live="off">
        {fmt(L, hz, 2)}<small>Hz</small>
      </div>
      <p className="hint">{t(L, 'hzHint')}</p>
      <div className="human">
        <div><b>{fmt(L, n.homesLit, 0)}</b><span>{t(L, 'homesLit')}</span></div>
        <div className={n.homesDark > 0 ? 'al' : ''}>
          <b>{fmt(L, n.homesDark, 0)}</b>
          <span>{t(L, 'homesDark')}{n.homesDark > 0 ? ` · ${t(L, 'people', { n: fmt(L, Math.round((n.homesDark * PEOPLE_PER_HOME) / 1000) * 1000, 0) })}` : ''}</span>
        </div>
        <div className={s.compromised ? 'al' : ''}><b>{fmt(L, s.compromised * METERS_PER_SQUARE, 0)}</b><span>{t(L, 'hacked')}</span></div>
      </div>
      <details className="tech">
        <summary className="label">{t(L, 'tech')}</summary>
        <div className="rows">
          <div className={n.injected ? 'al' : ''}><span>{t(L, 'consumption')}{n.injected ? ` · ${t(L, 'reported')}` : ''}</span><b>{fmt(L, n.consumption)} MW</b></div>
          <div><span>{t(L, 'generation')}</span><b>{fmt(L, n.generation)} MW</b></div>
          <div><span>{t(L, 'import')}</span><b>{fmt(L, n.sold)} MW</b></div>
          <div><span>{t(L, 'mdro')}</span><b>{fmt(L, n.mdro)} MW</b></div>
          <div><span>{t(L, 'mdua')}</span><b>{fmt(L, n.mdua)} MW</b></div>
          <div className={n.shed > 0.5 ? 'al' : ''}><span>{t(L, 'dark_mw')}</span><b>{fmt(L, n.shed)} MW</b></div>
        </div>
      </details>
    </section>
  );
}

export function Guard({ s }: { s: SimState }) {
  const L = s.lang;
  const on = s.mode === 'after';
  const st = (c: SimState['checks']['balance']) => (!on ? t(L, 'off') : t(L, c));
  const rows: [string, SimState['checks']['balance']][] = [
    ['chkBalance', s.checks.balance], ['chkNeighbors', s.checks.neighbors], ['chkCurve', s.checks.curve], ['chkPmu', s.checks.pmu],
  ];
  return (
    <section className="cell" aria-labelledby="guard-h">
      <div className="cellhead">
        <h2 id="guard-h" className="label" style={{ margin: 0 }}>{t(L, 'guard')}</h2>
        <span className="label">{on ? t(L, 'afterHint') : t(L, 'beforeHint')}</span>
      </div>
      <div className="checks" role="list">
        {rows.map(([k, c]) => (
          <div key={k} role="listitem" style={{ display: 'contents' }}>
            <span>{t(L, k)}</span>
            <span className={`st ${on ? c : ''}`}>{st(c)}</span>
          </div>
        ))}
        {on && s.phase === 'blocked' && <div className="verdict" role="status">{t(L, 'protected')}</div>}
      </div>
      {on && s.guard && (
        <details className="why" open>
          <summary className="label">{t(L, 'whyTitle')}</summary>
          <ul>
            {s.guard.report.checks.map((c) => (
              <li key={c.id} className={c.ok ? '' : 'bad'}><b>{c.id}</b> {checkSummary(L, c)}</li>
            ))}
            <li className={s.guard.decision.approved ? 'bad' : 'good'}><b>authorize</b> {decisionText(L, s.guard.decision)}
              {s.guard.decision.rows.map((r) => <div key={r.what} className="calc">{r.what} = {r.value.toFixed(1)} MW · |v| ≤ {r.limit.toFixed(1)} {r.ok ? '✓' : '✗'}</div>)}
            </li>
          </ul>
        </details>
      )}
    </section>
  );
}

const COMMANDS = ['attack meter 8', 'attack cluster 5 --via gsm', 'attack --via optical', 'attack --via gsm', 'step 3', 'next', 'prev', 'pause', 'resume', 'inspect meter 7', 'close', 'zoom cluster', 'flood', 'guard on', 'guard off', 'zoom chisinau', 'zoom out', 'scan', 'status', 'reset', 'clear', 'help', 'lang ro', 'lang en', 'lang ru', 'theme'];

export function renderLine(l: LogLine, lang: Lang) {
  if (l.raw !== undefined) return l.raw; // commands, and GridGuard's own computed lines
  const p = l.p && Object.fromEntries(Object.entries(l.p).map(([k, v]) => [k, typeof v === 'number' && k !== 'k' && k !== 'total' && k !== 'm' && k !== 'c' ? fmt(lang, v, 0) : v]));
  const txt = t(lang, l.k, p);
  if (l.tone === 'head') return `━━ ${t(lang, 'stepWord')} ${l.p?.k}/${l.p?.total} · ${txt}`;
  if (l.tone === 'what') return `→ ${txt}`;
  if (l.tone === 'how') return `   ${t(lang, 'howWord')}: ${txt}`;
  return txt;
}

// New output types itself out, fast (≤ 360 ms per line); old lines render whole.
function Typed({ text, fresh }: { text: string; fresh: boolean }) {
  const [n, setN] = useState(fresh && !reduced() ? 0 : text.length);
  useEffect(() => {
    if (n >= text.length) return;
    const t0 = performance.now(), dur = Math.min(360, text.length * 7);
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(text.length, Math.ceil(((now - t0) / dur) * text.length));
      setN(k);
      if (k < text.length) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <>{text.slice(0, Math.max(n, 0))}{n < text.length ? '' : ''}</>;
}

const PROMPT = 'root@gridguard:~$';

export function TerminalBody({ s, engine, chips = false, onRun }: { s: SimState; engine: Engine; chips?: boolean; onRun?: () => void }) {
  const L = s.lang;
  const [val, setVal] = useState('');
  const hist = useRef<string[]>([]);
  const hi = useRef(-1);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const firstId = useRef(s.log.length ? s.log[s.log.length - 1].id : 0);

  useLayoutEffect(() => { const el = logRef.current; if (el) el.scrollTop = el.scrollHeight; }, [s.log.length]);
  // keep the newest line in view while it types itself out
  useEffect(() => {
    const el = logRef.current; if (!el) return;
    const mo = new MutationObserver(() => { el.scrollTop = el.scrollHeight; });
    mo.observe(el, { childList: true, subtree: true, characterData: true });
    return () => mo.disconnect();
  }, []);

  const submit = (cmd: string) => {
    if (!cmd.trim()) return;
    hist.current.unshift(cmd);
    hi.current = -1;
    engine.run(cmd);
    setVal('');
    onRun?.();
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); submit(val); }
    else if (e.key === 'ArrowUp' && hist.current.length) {
      e.preventDefault(); hi.current = Math.min(hist.current.length - 1, hi.current + 1); setVal(hist.current[hi.current]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault(); hi.current = Math.max(-1, hi.current - 1); setVal(hi.current < 0 ? '' : hist.current[hi.current]);
    } else if (e.key === 'Tab' && val) {
      const m = COMMANDS.find((c) => c.startsWith(val.toLowerCase()));
      if (m) { e.preventDefault(); setVal(m); }
    } else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); submit('clear'); }
  };

  const running = s.phase !== 'idle';
  return (
    <>
      {chips && (
        <div className="chips" role="toolbar" aria-label={t(L, 'console')}>
          {running && <button onClick={() => (s.paused ? engine.resume() : engine.pause())}><Ico d={s.paused ? PLAY : PAUSE} />{s.paused ? 'resume' : 'pause'}</button>}
          <button className={running ? '' : 'primary'} onClick={() => submit(running ? 'reset' : 'attack')}>{running ? 'reset' : 'attack'}</button>
          <button onClick={() => engine.setMode(s.mode === 'after' ? 'before' : 'after')}>guard {s.mode === 'after' ? 'off' : 'on'}</button>
          <button onClick={() => submit(s.zoom === 'chisinau' ? 'zoom out' : 'zoom chisinau')}>zoom {s.zoom === 'chisinau' ? 'out' : 'chisinau'}</button>
          <button onClick={() => submit('scan')}>scan</button>
          <button onClick={() => submit('help')}>help</button>
        </div>
      )}
      <div className="tlog" ref={logRef} role="log" aria-live="polite" aria-label={t(L, 'console')}
        onClick={() => window.getSelection()?.isCollapsed && inputRef.current?.focus()}>
        {s.log.map((l) => (
          <div key={l.id} className={`tl ${l.tone}`}>
            {l.tone === 'cmd' && <span className="ps">{PROMPT} </span>}
            <Typed text={renderLine(l, L)} fresh={l.id > firstId.current && l.tone !== 'cmd'} />
          </div>
        ))}
        <label className="tl prompt-line">
          <span className="ps">{PROMPT} </span>
          <span className="typed">{val}</span><span className="blk" aria-hidden="true" />
          <input ref={inputRef} value={val} onChange={(e) => setVal(e.target.value)} onKeyDown={onKey}
            aria-label={t(L, 'console')} autoComplete="off" autoCapitalize="none" autoCorrect="off"
            spellCheck={false} enterKeyHint="send" />
        </label>
        {!val && !running && <div className="tl dim hintline">{t(L, 'tryHint')}</div>}
      </div>
    </>
  );
}

// Desktop: a macOS-style terminal window floating over the map. It lives behind the navbar's terminal button:
// red slides it off the bottom of the screen, yellow shrinks it back into the button, green maximises it.
export type TermState = 'open' | 'closed' | 'min';
export function TerminalWindow({ s, engine, state, setState }: { s: SimState; engine: Engine; state: TermState; setState: (v: TermState) => void }) {
  const L = s.lang;
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [max, setMax] = useState(false);
  const [origin, setOrigin] = useState('50% 0%');
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const outer = useRef<HTMLDivElement>(null);

  // Default spot: top-right of the map, over Ukraine (the only corner clear of the national story).
  // Re-checked on every open and on resize, so the window can never open off-screen.
  const place = (keep: boolean) => {
    const map = document.querySelector('.map') as HTMLElement | null;
    if (!map) return;
    const r = map.getBoundingClientRect();
    const w = innerWidth >= 1600 ? 560 : 440, h = innerWidth >= 1600 ? 340 : 280;
    setPos((p) => {
      const ok = keep && p && p.x >= 0 && p.y >= 56 && p.x + w <= innerWidth && p.y + 40 <= innerHeight;
      return ok ? p : { x: Math.round(Math.max(8, r.right - w - 20)), y: Math.round(Math.min(r.top + 72, innerHeight - h - 8)) };
    });
  };
  useLayoutEffect(() => { place(true); }, [state]);
  useEffect(() => {
    const f = () => place(true);
    addEventListener('resize', f);
    return () => removeEventListener('resize', f);
  }, []);

  // yellow/minimise shrinks toward the navbar button
  useLayoutEffect(() => {
    const btn = document.querySelector('.termbtn') as HTMLElement | null;
    if (!btn || !pos) return;
    const b = btn.getBoundingClientRect();
    const x = max ? 24 : pos.x, y = max ? 80 : pos.y;
    setOrigin(`${b.left + b.width / 2 - x}px ${b.top + b.height / 2 - y}px`);
  }, [pos, max, state]);

  useEffect(() => {
    if (state !== 'open') return;
    const id = requestAnimationFrame(() => (outer.current?.querySelector('input') as HTMLInputElement | null)?.focus());
    return () => cancelAnimationFrame(id);
  }, [state]);

  const clamp = (x: number, y: number) => {
    const w = outer.current?.firstElementChild instanceof HTMLElement ? outer.current.firstElementChild.offsetWidth : 520;
    return { x: Math.min(Math.max(8, x), innerWidth - w - 8), y: Math.min(Math.max(64, y), innerHeight - 52) };
  };
  const down = (e: RPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button') || !pos) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (max) {
      // like macOS: grabbing a maximised window restores it under the pointer, at the same relative spot on the bar
      const bar = e.currentTarget.getBoundingClientRect();
      const w = innerWidth >= 1600 ? 560 : 440;
      const dx = ((e.clientX - bar.left) / bar.width) * w, dy = e.clientY - bar.top;
      const p = { x: e.clientX - dx, y: e.clientY - dy };
      setMax(false);
      setPos(p);
      drag.current = { dx, dy };
      return;
    }
    drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
  };
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const p = clamp(e.clientX - drag.current.dx, e.clientY - drag.current.dy);
    outer.current!.style.transform = `translate(${p.x}px, ${p.y}px)`; // 1:1 with the pointer, no React render
  };
  const up = (e: RPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    setPos(clamp(e.clientX - drag.current.dx, e.clientY - drag.current.dy));
    drag.current = null;
  };

  if (!pos) return null;
  const at = max ? { x: 24, y: 80 } : pos;
  return (
    <div ref={outer} className="termpos" style={{ transform: `translate(${at.x}px, ${at.y}px)` }}>
      <div className={`termwin ${max ? 'max' : ''} ${state}`} role="dialog" aria-label={t(L, 'console')} aria-hidden={state !== 'open'}
        style={{ transformOrigin: origin }} {...({ inert: state !== 'open' ? '' : undefined } as object)}>
        <div className="termbar" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          onDoubleClick={() => setMax(!max)}>
          <span className="lights">
            <button className="tl-red" aria-label={t(L, 'close')} onClick={() => setState('closed')}><i>×</i></button>
            <button className="tl-yellow" aria-label={t(L, 'minimize')} onClick={() => setState('min')}><i>–</i></button>
            <button className="tl-green" aria-label={t(L, max ? 'restore' : 'maximize')} onClick={() => setMax(!max)}><i>{max ? '–' : '+'}</i></button>
          </span>
          <span className="ttitle">root@gridguard: ~/fdi-sim</span>
          <span className="tright">
            {s.phase !== 'idle' && s.phase !== 'blocked' && s.phase !== 'blackout' && (
              <button className={`tpause ${s.paused ? 'on' : ''}`} onClick={() => (s.paused ? engine.resume() : engine.pause())}
                aria-label={t(L, s.paused ? 'resume' : 'pause')}>
                <Ico d={s.paused ? PLAY : PAUSE} /> {t(L, s.paused ? 'resume' : 'pause')}
              </button>
            )}
            <span className={`tstate ${s.paused ? 'hold' : s.phase === 'idle' ? '' : s.phase === 'blocked' ? 'done' : 'run'}`}>
              {s.paused ? 'paused' : s.phase === 'idle' ? 'idle' : s.phase === 'blocked' ? 'blocked' : 'running'}
            </span>
          </span>
        </div>
        <div className="termbody">
          <TerminalBody s={s} engine={engine} />
        </div>
      </div>
    </div>
  );
}

export function Legend({ L }: { L: Lang }) {
  return (
        <div className="legend" aria-label={t(L, 'legend')}>
          <div><i style={{ height: 3, background: 'var(--kv400)' }} />400 kV</div>
          <div><i style={{ height: 2, background: 'var(--kv330)' }} />330 kV</div>
          <div><i style={{ height: 1, background: 'var(--kv110)' }} />110 kV</div>
          <div><i style={{ height: 0, borderTop: '2px dashed var(--fake)' }} />{t(L, 'fake')}</div>
          <div><i style={{ height: 5, background: 'var(--alert)' }} />{t(L, 'overload')}</div>
          <div><i style={{ height: 0, borderTop: '2px dashed var(--alert)' }} />{t(L, 'tripped')}</div>
          <div><i style={{ height: 10, background: 'repeating-linear-gradient(45deg, var(--alert) 0 1.5px, transparent 1.5px 5px)', outline: '1px dashed var(--alert)' }} />{t(L, 'dark_mw')}</div>
        </div>
  );
}
