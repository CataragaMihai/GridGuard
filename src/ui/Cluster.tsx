import { useEffect, useRef, useState } from 'react';
import type { Hot } from './Meter3D.ts';
import { STEPS, stepKeys, type Engine, type SimState } from '../sim/engine.ts';
import { t, fmt } from '../i18n.ts';
import { MeterInspect, CloseX } from './MeterInspect.tsx';

// Drawn icons: U+25B6 and U+25C0 turn into colour emoji on iOS.
export const PREV = 'M10 3 5 8l5 5', NEXT = 'M6 3l5 5-5 5', PAUSE = 'M5 3v10M11 3v10', PLAY = 'M5 3v10l8-5z';
export const Ico = ({ d }: { d: string }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill={d === PLAY ? 'currentColor' : 'none'}
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);

// The step card: one step at a time, small, docked at the map's right edge or a corner, so the animation stays in view.
// Dots jump to any step (the story then holds there); prev/next step; the middle button plays or pauses.
export function StoryPanel({ s, engine, compact = false }: { s: SimState; engine: Engine; compact?: boolean }) {
  const L = s.lang;
  const [why, setWhy] = useState(false);
  if ((s.phase === 'idle' && !s.step) || !s.step) return null;
  const txt = engine.stepText(s.step);
  const num = (p: Record<string, string | number>) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === 'number' && !['k', 'total', 'm', 'c'].includes(k) ? fmt(L, v, 0) : v]));
  const p = num(txt.p);
  const keys = stepKeys(s);
  const playing = !s.held && !s.paused && s.step < STEPS;
  const defense = s.mode === 'after' && s.step >= 6;
  const dots = (
    <div className="dots" role="tablist" aria-label={t(L, 'storyTitle')}>
      {keys.map((k, i) => (
        <button key={k} role="tab" aria-selected={s.step === i + 1} className={s.step === i + 1 ? 'now' : s.step > i + 1 ? 'done' : ''}
          title={`${i + 1}. ${t(L, k, p)}`} onClick={() => engine.goto(i + 1)}>{i + 1}</button>
      ))}
    </div>
  );
  // phone: dots + one row (prev, title, next, why); pause and reset live in the sheet chips
  if (compact) return (
    <section className={`story card compact ${defense ? 'def' : ''}`} aria-label={`${t(L, 'storyTitle')} · ${t(L, 'stepWord')} ${s.step}/${STEPS}`}>
      {dots}
      <div className="stepbar">
        <button className="ghost" onClick={() => engine.goto(s.step - 1)} disabled={s.step <= 1} aria-label={t(L, 'prevStep')}><Ico d={PREV} /></button>
        <div className="stepbody steptitle" key={s.step}><b>{t(L, txt.title, p)}</b></div>
        <button className="ghost" onClick={() => engine.goto(s.step + 1)} disabled={s.step >= STEPS} aria-label={t(L, 'nextStep')}><Ico d={NEXT} /></button>
        <button className={`ghost whybtn ${why ? 'on' : ''}`} aria-pressed={why} aria-label={t(L, 'whyShort')} onClick={() => setWhy(!why)}>?</button>
      </div>
      {why && <p className="stephow">{t(L, txt.how, p)}</p>}
    </section>
  );
  return (
    <section className={`story card ${defense ? 'def' : ''}`} aria-label={t(L, 'storyTitle')}>
      {dots}
      <div className="stepbody" key={s.step}>
        <div className="steptitle"><b>{t(L, txt.title, p)}</b></div>
        {why && <p className="stephow">{t(L, txt.how, p)}</p>}
      </div>
      <div className="storyctl">
        <button className="ghost" onClick={() => engine.goto(s.step - 1)} disabled={s.step <= 1} aria-label={t(L, 'prevStep')}><Ico d={PREV} /></button>
        {s.step >= STEPS ? (
          // the story is over: start again instead of "continue"
          <button className="ghost play on" onClick={() => engine.reset()}>↻ {t(L, 'resetSim')}</button>
        ) : (
          <button className={`ghost play ${playing ? '' : 'on'}`} onClick={() => (playing ? engine.pause() : engine.resume())}>
            <Ico d={playing ? PAUSE : PLAY} /> {t(L, playing ? 'pause' : 'resume')}
          </button>
        )}
        <button className="ghost" onClick={() => engine.goto(s.step + 1)} disabled={s.step >= STEPS} aria-label={t(L, 'nextStep')}><Ico d={NEXT} /></button>
        <button className={`ghost whybtn ${why ? 'on' : ''}`} aria-pressed={why} onClick={() => setWhy(!why)}>{t(L, 'whyShort')}</button>
      </div>
    </section>
  );
}

// The meter in real 3D (three.js, loaded only when the card opens): drag to orbit; it comes apart to show where the attack happens.
export function MeterView({ s, engine }: { s: SimState; engine: Engine }) {
  const L = s.lang;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctl = useRef<import('./Meter3D.ts').MeterCtl | null>(null);
  const [ready, setReady] = useState(false);
  const [inspect, setInspect] = useState(false);
  const [covered, setCovered] = useState(false); // the extended view's canvas stands in for the card's while it grows
  const story = s.meterN === s.target.label && s.meterDc === s.target.dc && s.via === 'optical' && s.phase !== 'idle';
  const hot: Hot = !story ? '' : s.cstage === 2 ? 'port' : s.cstage === 3 ? 'key' : s.cstage === 4 ? 'plc' : '';
  const owned = !s.quarantined && ((story && s.cstage >= 2) || s.cstage >= 4);
  const exploded = story && s.cstage >= 3; // the card only plays the story: the case opens when the key is stolen

  useEffect(() => {
    if (!s.meterOpen || ctl.current) return;
    let dead = false;
    import('./Meter3D.ts').then(({ createMeter }) => {
      if (dead || !canvasRef.current) return;
      ctl.current = createMeter(canvasRef.current);
      setReady(true);
    });
    return () => { dead = true; };
  }, [s.meterOpen]);
  useEffect(() => () => { ctl.current?.dispose(); ctl.current = null; }, []);
  useEffect(() => { if (!s.meterOpen) setInspect(false); }, [s.meterOpen]);
  useEffect(() => { ctl.current?.setActive(!inspect); }, [inspect]); // the card's 3D sleeps while the extended view is open
  useEffect(() => {
    const c = ctl.current; if (!c) return;
    c.setExploded(exploded); c.setHot(hot); c.setOwned(owned); c.setLabel(s.meterN);
  }, [ready, exploded, hot, owned, s.meterN]);
  // every opening starts fresh: the card forgets how it was last turned or zoomed, then takes the story's state again
  useEffect(() => {
    const c = ctl.current; if (!c || !s.meterOpen) return;
    c.home(); c.setExploded(exploded);
  }, [ready, s.meterOpen, s.meterN]); // eslint-disable-line react-hooks/exhaustive-deps

  return (<>
    <aside className={`meterview ${s.meterOpen ? 'on' : ''}`} aria-hidden={!s.meterOpen} aria-label={t(L, 'meterN', { n: s.meterN })}>
      <header>
        <div>
          <h3>{t(L, 'meterN', { n: s.meterN })} · {t(L, 'cluster')} {s.meterDc + 1}</h3>
          <p><b>ADDAX AD11A.1-14-1</b><br />{t(L, 'meterSub')}</p>
        </div>
        <button className="xbtn" onClick={() => engine.setMeter(false)} aria-label={t(L, 'close')}><CloseX /></button>
      </header>
      <div className={`m3dstage gl ${covered ? 'covered' : ''}`}>
        <canvas ref={canvasRef} aria-label={t(L, 'meterN', { n: s.meterN })} />
        {!ready && <span className="m3dload">3D…</span>}
      </div>
      <button className="ghost seemore" onClick={() => setInspect(true)} aria-haspopup="dialog">{t(L, 'seeMore')} <span aria-hidden="true">↗</span></button>
    </aside>
    <MeterInspect lang={L} open={inspect} armed={s.meterOpen} onClose={() => setInspect(false)} hot={hot} owned={owned}
      origin={{ getRect: () => canvasRef.current?.getBoundingClientRect() ?? null, getPose: () => ctl.current?.getPose() ?? null, exploded: !!exploded, cover: setCovered }} />
  </>);
}
