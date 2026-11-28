import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Engine } from './sim/engine.ts';
import { MapView } from './ui/MapView.tsx';
import { Lab } from './ui/Lab.tsx';
import { Impact, Guard, TerminalBody, TerminalWindow, useHz, numbers, pulseOf, type TermState } from './ui/Panels.tsx';
import { t, fmt, type Lang } from './i18n.ts';

const store = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

const engine = new Engine(
  (['ro', 'en', 'ru'].includes(store('gg-lang') ?? '') ? store('gg-lang') : 'ro') as Lang,
  (document.documentElement.dataset.theme as 'dark' | 'light') ?? 'dark',
);

function usePhone() {
  const q = '(max-width: 1023px)';
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const f = () => setM(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  return m;
}

const SHEET_PEEK = 92; // keep in sync with --peek in styles.css
// padding-bottom of the sheet is 12 + the safe area, so the closed offset follows the safe area too
const closedY = (el: HTMLElement) => el.offsetHeight - SHEET_PEEK - (parseFloat(getComputedStyle(el).paddingBottom) - 12);

export function App() {
  const s = useSyncExternalStore(engine.subscribe, engine.get);
  const phone = usePhone();
  const L = s.lang;
  const [sheet, setSheet] = useState(false);
  // swipe the terminal sheet by its handle: follows the finger, then snaps open or closed (a tap toggles)
  const sheetRef = useRef<HTMLElement>(null);
  const sheetDrag = useRef<{ y: number; open: boolean; moved: boolean } | null>(null);
  const sheetDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    sheetDrag.current = { y: e.clientY, open: sheet, moved: false };
    sheetRef.current!.style.transition = 'none';
  };
  const sheetMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = sheetDrag.current; if (!d) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > 6) d.moved = true;
    const el = sheetRef.current!, closed = closedY(el);
    el.style.transform = `translateY(${Math.max(0, Math.min(closed, (d.open ? 0 : closed) + dy))}px)`;
  };
  const sheetUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = sheetDrag.current; if (!d) return;
    sheetDrag.current = null;
    const el = sheetRef.current!;
    el.style.transition = ''; el.style.transform = '';
    const dy = e.clientY - d.y;
    const next = !d.moved ? !d.open : d.open ? dy < 60 : dy < -60;
    setSheet(next);
  };
  const [term, setTerm] = useState<TermState>('min');
  const [lab, setLab] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    if (!menu) return;
    const raf = setTimeout(() => document.querySelector<HTMLElement>('#mainmenu .mrow')?.focus(), 60); // the drawer is still visibility:hidden for a moment under reduced motion
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    addEventListener('keydown', key);
    return () => { clearTimeout(raf); removeEventListener('keydown', key); document.querySelector<HTMLElement>('.nav-toggle')?.focus(); };
  }, [menu]);

  useEffect(() => {
    document.documentElement.dataset.theme = s.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', s.theme === 'dark' ? '#121110' : '#f3f1ec');
    save('gg-theme', s.theme);
  }, [s.theme]);
  useEffect(() => { document.documentElement.lang = L; save('gg-lang', L); }, [L]);


  const guardOn = s.mode === 'after';
  const header = (
    <>
    <header className="hdr">
      <span className="brand">GRIDGUARD</span>
      <button role="switch" aria-checked={guardOn} className={`sw guardsw ${guardOn ? 'on' : ''}`}
        onClick={() => engine.setMode(guardOn ? 'before' : 'after')}>
        <span className="swlabel">{t(L, phone ? 'guardShort' : 'guard')}</span>
        <span className="track" aria-hidden="true"><span className="knob" /></span>
        <span className="swstate">{guardOn ? 'ON' : 'OFF'}</span>
      </button>
      <button className={`nav-toggle ${menu ? 'open' : ''}`} aria-expanded={menu} aria-controls="mainmenu"
        aria-label={menu ? t(L, 'close') : t(L, 'menu')} onClick={() => setMenu(!menu)}>
        <span /><span /><span />
      </button>
    </header>
    <div className="menu-scrim" aria-hidden="true" onClick={() => setMenu(false)} />
    <aside id="mainmenu" className={`menudrawer ${menu ? 'open' : ''}`} aria-label={t(L, 'menu')}
      {...({ inert: menu ? undefined : '' } as object)}>
      <p className="menu-head">{t(L, 'menu')}</p>
      {!phone && (
        <button className="mrow" aria-pressed={term === 'open'} onClick={() => { setTerm(term === 'open' ? 'min' : 'open'); setMenu(false); }}>
          <span className="mrow-label">{t(L, 'terminal')}</span><span className="mrow-val">{term === 'open' ? 'ON' : 'OFF'}</span>
        </button>
      )}
      <button className="mrow" aria-pressed={lab} onClick={() => { setLab(!lab); setMenu(false); }}>
        <span className="mrow-label">{t(L, 'labShort')}</span><span className="mrow-val">{lab ? 'ON' : 'OFF'}</span>
      </button>
      <div className="mrow">
        <span className="mrow-label">{t(L, 'theme')}</span>
        <button role="switch" aria-checked={s.theme === 'dark'} aria-label={`${t(L, 'theme')}: ${t(L, s.theme)}`}
          className={`sw themesw ${s.theme}`} onClick={() => engine.setTheme(s.theme === 'dark' ? 'light' : 'dark')}>
          <span className="track" aria-hidden="true">
            <span className="knob">
              <svg className="tsvg" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
                {s.theme === 'dark' ? (
                  <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" fill="currentColor" />
                ) : (
                  <g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                    <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />
                    <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
                  </g>
                )}
              </svg>
            </span>
          </span>
        </button>
      </div>
      <div className="mrow">
        <span className="mrow-label">{t(L, 'language')}</span>
        <div className="seg langs" role="group" aria-label={t(L, 'language')}>
          {(['ro', 'en', 'ru'] as const).map((l) => (
            <button key={l} aria-pressed={L === l} onClick={() => engine.setLang(l)}>{l}</button>
          ))}
        </div>
      </div>
    </aside>
    </>
  );

  return (
    <div className={`app ${s.paused ? 'paused' : ''}`}>
      {header}
      <MapView s={s} engine={engine} phone={phone} />
      {phone ? (
        <>
          <Strip s={s} />
          <section ref={sheetRef} className="sheet term" data-open={sheet} aria-label={t(L, 'console')}>
            <button className="handle" aria-expanded={sheet} aria-label={t(L, 'console')}
              onPointerDown={sheetDown} onPointerMove={sheetMove} onPointerUp={sheetUp} onPointerCancel={sheetUp}
              onKeyDown={(e) => { if (e.key === 'ArrowUp') setSheet(true); if (e.key === 'ArrowDown') setSheet(false); }}>
              <i />
            </button>
            <TerminalBody s={s} engine={engine} chips onRun={() => setSheet(false)} />
          </section>
        </>
      ) : (
        <aside className="side">
          <Impact s={s} />
          <Guard s={s} />
          <p className="honest">{t(L, 'honest')}</p>
        </aside>
      )}
      {!phone && <TerminalWindow s={s} engine={engine} state={term} setState={setTerm} />}
      {lab && <Lab onClose={() => setLab(false)} L={L} />}
    </div>
  );

}

// isolated so the per-second clock and the per-frame Hz tween don't re-render the map
function Strip({ s }: { s: ReturnType<Engine['get']> }) {
  const L = s.lang;
  const hz = useHz(s.freq, s.phase === 'idle' || s.phase === 'blocked');
  const n = numbers(s);
  const fails = Object.values(s.checks).filter((c) => c === 'fail').length;
  // one status at a time so the strip stays a single row: protected > homes dark > anomalies > pulse
  const status =
    s.mode === 'after' && s.phase === 'blocked' ? <span className="verdict sm status">{t(L, 'protected')}</span>
    : n.homesDark > 0 ? <span className="status alert">{fmt(L, n.homesDark, 0)} {t(L, 'homesShort')}</span>
    : s.mode === 'after' && s.phase !== 'idle' ? <span className="status">{t(L, 'anomalies', { n: fails })}</span>
    : <span className={`pulse status ${pulseOf(hz)}`}><i />{t(L, pulseOf(hz))}</span>;
  return (
    <div className="strip" style={{ zIndex: 5 }} aria-label={t(L, 'pulse')}>
      <b className={pulseOf(hz) !== 'stable' ? 'alert' : ''}>{fmt(L, hz, 2)}</b><span className="unit">Hz</span>{status}
    </div>
  );
}
