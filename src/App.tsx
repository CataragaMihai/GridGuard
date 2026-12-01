import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Engine } from './sim/engine.ts';
import { MapView } from './ui/MapView.tsx';
import { ExplorerOverlay } from './ui/Explorer.tsx';
import { Impact, Guard, TerminalBody, useHz, numbers, pulseOf } from './ui/Panels.tsx';
import { t, fmt, type Lang } from './i18n.ts';

const store = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

const engine = new Engine(
  (['ro', 'en', 'ru'].includes(store('gg-lang') ?? '') ? store('gg-lang') : 'ro') as Lang,
  (document.documentElement.dataset.theme as 'dark' | 'light') ?? 'dark',
);

// the shield: six facets of the grid, in the app's green (follows the theme through CSS variables)
const FACETS: [string, number][] = [['M32 30 32 4 56 13Z', 1], ['M32 30 56 13V34Z', 0.55], ['M32 30 56 34 32 60Z', 0.28], ['M32 30 32 60 8 34Z', 0.7], ['M32 30 8 34V13Z', 0.4], ['M32 30 8 13 32 4Z', 0.85]];
const Mark = () => (
  <svg className="brandico" viewBox="0 0 64 64" aria-hidden="true">
    {FACETS.map(([d, o]) => <path key={d} d={d} fillOpacity={o} />)}
  </svg>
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
  const [gx, setGx] = useState(false); // Grid Explorer overlay
  const closeGx = useCallback(() => setGx(false), []);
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
  // the terminal lives in the right column's lower corner; the navbar button points at it (a short pulse) and puts the cursor in it
  const termRef = useRef<HTMLElement>(null);
  const [tw, setTw] = useState<'normal' | 'min' | 'max'>('normal'); // Windows-style window state of the docked terminal
  const showTerm = () => {
    const el = termRef.current; if (!el) return;
    if (tw === 'min') setTw('normal');
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); // restart the pulse on every click
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    requestAnimationFrame(() => el.querySelector('input')?.focus({ preventScroll: true })); // after a minimised terminal has re-rendered open
  };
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
  const themeSwitch = (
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
  );
  const langSeg = (
      <div className="seg langs" role="group" aria-label={t(L, 'language')}>
        {(['ro', 'en', 'ru'] as const).map((l) => (
          <button key={l} aria-pressed={L === l} onClick={() => engine.setLang(l)}>{l}</button>
        ))}
      </div>
  );

  const header = (
    <>
    <header className="hdr">
      <span className="brandwrap"><span className="brand">GRIDGUARD</span><Mark /></span>
      <button role="switch" aria-checked={guardOn} className={`sw guardsw ${guardOn ? 'on' : ''}`}
        onClick={() => engine.setMode(guardOn ? 'before' : 'after')}>
        <span className="swlabel">{t(L, phone ? 'guardShort' : 'guard')}</span>
        <span className="track" aria-hidden="true"><span className="knob" /></span>
        <span className="swstate">{guardOn ? 'ON' : 'OFF'}</span>
      </button>
      {!phone && !gx && ( // the attack terminal belongs to the map, not to Grid Explorer
        <button className="ghost termbtn" onClick={showTerm}>
          <span aria-hidden="true">&gt;_</span>{t(L, 'attackTerm')}
        </button>
      )}
      {phone ? (
        <button className={`nav-toggle ${menu ? 'open' : ''}`} aria-expanded={menu} aria-controls="mainmenu"
          aria-label={menu ? t(L, 'close') : t(L, 'menu')} onClick={() => setMenu(!menu)}>
          <span /><span /><span />
        </button>
      ) : (
        <>
          <span className="spacer" />
          {themeSwitch}
          {langSeg}
        </>
      )}
    </header>
    {phone && <div className="menu-scrim" aria-hidden="true" onClick={() => setMenu(false)} />}
    {phone && <aside id="mainmenu" className={`menudrawer ${menu ? 'open' : ''}`} aria-label={t(L, 'menu')}
      {...({ inert: menu ? undefined : '' } as object)}>
      <p className="menu-head">{t(L, 'menu')}</p>
      <div className="mrow">
        <span className="mrow-label">{t(L, 'theme')}</span>
        {themeSwitch}
      </div>
      <div className="mrow">
        <span className="mrow-label">{t(L, 'language')}</span>
        {langSeg}
      </div>
    </aside>}
    </>
  );

  return (
    <div className={`app ${s.paused ? 'paused' : ''}`}>
      {header}
      <MapView s={s} engine={engine} phone={phone} onExplorer={() => setGx(true)} />
      {gx && <ExplorerOverlay s={s} engine={engine} onClose={closeGx} />}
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
          <section ref={termRef} className={`sideterm ${tw}`} aria-label={t(L, 'console')}>
            <div className="stbar" onDoubleClick={(e) => !(e.target as HTMLElement).closest('button') && setTw(tw === 'max' ? 'normal' : 'max')}>
              <span className="wtab"><b aria-hidden="true">&gt;_</b>root@gridguard: ~</span>
              {(s.paused || s.phase !== 'idle') && (
                <span className={`tstate ${s.paused ? 'hold' : s.phase === 'blocked' ? 'done' : 'run'}`}>
                  {s.paused ? 'paused' : s.phase === 'blocked' ? 'blocked' : 'running'}
                </span>
              )}
              <span className="wctl">
                <button aria-label={t(L, 'minimize')} onClick={() => setTw(tw === 'min' ? 'normal' : 'min')}><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M0 5.5h10" /></svg></button>
                <button aria-label={t(L, tw === 'max' ? 'restore' : 'maximize')} onClick={() => setTw(tw === 'max' ? 'normal' : 'max')}>
                  <svg viewBox="0 0 10 10" aria-hidden="true">{tw === 'max' ? <path d="M2.5 2.5V.5h7v7h-2M.5 2.5h7v7h-7z" /> : <path d="M.5.5h9v9h-9z" />}</svg>
                </button>
                <button className="x" aria-label={t(L, 'close')} onClick={() => { engine.run('clear'); setTw('min'); }}><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M.5.5l9 9M9.5.5l-9 9" /></svg></button>
              </span>
            </div>
            <div className="termbody" hidden={tw === 'min'}><TerminalBody s={s} engine={engine} /></div>
          </section>
        </aside>
      )}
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
