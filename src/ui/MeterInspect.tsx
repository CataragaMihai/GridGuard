import { useEffect, useRef, useState } from 'react';
import type { Hot, MeterCtl, PartId, Pose } from './Meter3D.ts';
import { t, type Lang } from '../i18n.ts';
import { PARTS, SPECS, SOURCE, FACTS, TXT, PART_SPECS, DATASHEET_URL, MAKER_URL, pick } from './meterSpecs.ts';

export const CloseX = () => (
  <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M5 5l12 12M17 5L5 17" /></svg>
);

// The extended view: the meter in a big stage you can orbit, pan and zoom into without limit, next to its parts and full specifications.
// A native <dialog> (focus trap, Escape, inert page, focus returns to the button that opened it) over a blurred page.
// Opening is not a cut: the big canvas starts exactly over the card's meter (same size, same camera angle) and grows into the stage while
// the rest of the view fades in around it. Closing plays it backwards, into the card.
export interface Origin {
  getRect: () => DOMRect | null; // where the card's 3D canvas is on screen
  getPose: () => Pose | null;    // the card camera's angle at this moment
  exploded: boolean;
  cover: (v: boolean) => void;   // hide the card's own canvas while the big one stands in for it
}
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
const HOME = { transform: 'none' };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// the stage's size once the dialog is open (same arithmetic as the CSS), so the 3D buffers can be allocated before it is
const stageSize = () => {
  const W = innerWidth, H = innerHeight;
  if (W <= 900) return { w: W, h: Math.max(280, Math.round(H * 0.48)) };
  return { w: Math.round(W - 2 * 24 - 2 - Math.min(560, Math.max(380, W * 0.36))), h: H - 2 * 24 - 2 };
};

export function MeterInspect({ lang, open, armed, onClose, hot, owned, origin }: { lang: Lang; open: boolean; armed: boolean; onClose: () => void; hot: Hot; owned: boolean; origin?: Origin }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctl = useRef<MeterCtl | null>(null);
  const building = useRef<Promise<MeterCtl | null> | null>(null);
  const leaving = useRef(false);
  const [ready, setReady] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [sel, setSel] = useState<PartId | null>(null);
  const side = useRef<HTMLDivElement>(null);

  // the big canvas, shrunk and clipped so that it covers exactly the card's canvas
  const fit = (rect: DOMRect | null | undefined) => {
    const el = wrap.current?.parentElement; if (!el || !rect || !rect.height) return null;
    const S = el.getBoundingClientRect(), sc = rect.height / S.height;
    const dx = rect.left + rect.width / 2 - (S.left + S.width / 2), dy = rect.top + rect.height / 2 - (S.top + S.height / 2);
    return { transform: `translate(${dx}px, ${dy}px) scale(${sc})` };
  };

  // The 3D scene is built quietly while the card is on screen (it takes about half a second), then sleeps until the view opens:
  // that is what lets the opening start moving at once. It lives only while a meter card is open, so it costs nothing otherwise.
  const build = () => building.current ??= import('./Meter3D.ts').then(({ createMeter }) => {
    if (!canvasRef.current) return null;
    const c = createMeter(canvasRef.current, { inspect: true });
    c.setActive(false);
    ctl.current = c; setReady(true);
    void c.warm(stageSize()); // shaders, textures and the big buffers are prepared now, not during the opening
    return c;
  });
  useEffect(() => {
    if (!armed) return;
    const ric = 'requestIdleCallback' in window;
    const h = ric ? window.requestIdleCallback(() => { void build(); }, { timeout: 1500 }) : window.setTimeout(() => { void build(); }, 900);
    return () => {
      if (ric) window.cancelIdleCallback(h); else clearTimeout(h);
      building.current = null; ctl.current?.dispose(); ctl.current = null; setReady(false);
    };
  }, [armed]);

  useEffect(() => {
    const d = dlg.current; if (!d) return;
    if (!open) { if (d.open) d.close(); ctl.current?.setActive(false); return; }
    let dead = false;
    leaving.current = false;
    d.classList.remove('leaving', 'morphing', 'settled');
    d.showModal();
    const el = wrap.current;
    el?.getAnimations().forEach((a) => a.cancel());
    const f = calm() ? null : fit(origin?.getRect());
    if (el) { el.style.transform = f?.transform ?? ''; el.style.opacity = '0'; }
    if (f) d.classList.add('morphing');
    setSel(null); setExploded(!!origin?.exploded);
    void build()?.then((c) => {
      if (dead || !c) return;
      c.begin(f ? origin?.getPose() ?? null : null, !!origin?.exploded);
      c.setActive(true);
      // after the first frame at the right size: the card hands over to the big canvas, which grows into place
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (dead) return;
        origin?.cover(true);
        if (!el) return;
        el.style.opacity = '';
        if (!f) { el.style.transform = ''; d.classList.add('settled'); return; }
        const a = el.animate([f, HOME], { duration: 720, easing: EASE, fill: 'forwards' });
        c.resetView(720);
        a.finished.then(() => { if (dead) return; el.style.transform = ''; a.cancel(); d.classList.remove('morphing'); d.classList.add('settled'); }, () => {});
      }));
    });
    return () => { dead = true; };
  }, [open]);
  useEffect(() => { const c = ctl.current; if (c) { c.setHot(hot); c.setOwned(owned); } }, [ready, hot, owned]);
  useEffect(() => { ctl.current?.setExploded(exploded); }, [ready, exploded]);

  // closing: the meter shrinks back into the card, the rest fades away, then the dialog goes
  const requestClose = () => {
    const d = dlg.current, el = wrap.current;
    if (!d || leaving.current) return;
    leaving.current = true;
    const done = () => { origin?.cover(false); leaving.current = false; onClose(); };
    const to = calm() ? null : fit(origin?.getRect());
    if (!to || !el) { done(); return; }
    d.classList.remove('settled'); d.classList.add('leaving', 'morphing');
    const pose = origin?.getPose(); if (pose) ctl.current?.moveTo(pose, 480);
    el.getAnimations().forEach((a) => a.cancel());
    el.animate([HOME, to], { duration: 480, easing: EASE, fill: 'forwards' }).finished.then(done, done);
  };

  const toTop = () => side.current?.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
  const fly = (id: PartId) => {
    if (sel === id) { back(); return; }
    setSel(id); toTop();
    if (ctl.current?.focus(id)) setExploded(true); // a part inside the case: the model opens up first
  };
  const back = () => { setSel(null); ctl.current?.resetView(); toTop(); };
  const target: Record<string, PartId> = { port: 'port', key: 'key', plc: 'plc' };
  const isTarget = (id: PartId) => !!hot && target[hot] === id;
  const info = sel ? PARTS.find((p) => p.id === sel) ?? null : null;
  const rows = (list: [string | [string, string, string], string | [string, string, string]][]) => (
    <dl className="insp-dl">{list.map(([k, v], i) => (<div key={i}><dt>{pick(lang, k)}</dt><dd>{pick(lang, v)}</dd></div>))}</dl>
  );

  return (
    <dialog ref={dlg} className="insp" aria-labelledby="insp-title"
      onCancel={(e) => { e.preventDefault(); requestClose(); }}
      onClick={(e) => { if (e.target === dlg.current) requestClose(); }}>
      <div className="insp-shell">
        <button className="xbtn insp-x" onClick={requestClose} aria-label={t(lang, 'close')}><CloseX /></button>

        <section className="insp-stage" aria-label="3D">
          <header>
            <h2 id="insp-title">ADDAX AD11A.1-14-1</h2>
            <p>{t(lang, 'inspSub')}</p>
          </header>
          <div className="insp-canvas" ref={wrap}>
            <canvas ref={canvasRef} aria-label="ADDAX AD11A.1-14-1" />
            {!ready && <span className="m3dload">3D…</span>}
          </div>
          <div className="insp-tools" role="toolbar" aria-label="3D">
            <button className="ghost" onClick={() => setExploded(!exploded)} aria-pressed={exploded}>{t(lang, exploded ? 'assemble' : 'explode')}</button>
            <button className="ghost" onClick={back}>{t(lang, 'inspReset')}</button>
            <button className="ghost sq" onClick={() => ctl.current?.zoom(0.6)} aria-label={t(lang, 'viewIn')}>+</button>
            <button className="ghost sq" onClick={() => ctl.current?.zoom(1.6)} aria-label={t(lang, 'viewOut')}>−</button>
          </div>
          <p className="insp-hint">{t(lang, 'inspHint')}</p>
        </section>

        <aside className="insp-side" aria-label={t(lang, 'inspSpecs')}>
          <div ref={side} className="insp-scroll">
          <div className="insp-bar">
            {info ? <button className="insp-back" onClick={back}>← {pick(lang, TXT.back)}</button> : <span className="label">{pick(lang, TXT.overview)}</span>}
          </div>

          {info ? (
            <section className="insp-detail" aria-live="polite">
              <h2>{pick(lang, info.name)}</h2>
              <p className="insp-tag">{isTarget(info.id) ? `${pick(lang, TXT.target)} · ` : ''}{pick(lang, info.real ? TXT.fromPhotos : TXT.representative)}</p>
              <p className="insp-role">{pick(lang, info.role)}</p>
              <h3>{pick(lang, TXT.partSpecs)}</h3>
              {rows(PART_SPECS[info.id])}
            </section>
          ) : (
            <section aria-label={pick(lang, TXT.facts)}>
              <ul className="insp-facts">
                {FACTS.map((f) => <li key={f.value}><b>{f.value}</b><span>{pick(lang, f.label)}</span></li>)}
              </ul>
            </section>
          )}

          <section>
            <h3>{t(lang, 'inspParts')}</h3>
            {[false, true].map((inside) => (
              <div key={String(inside)} className="insp-group">
                <p className="label">{pick(lang, inside ? TXT.inside : TXT.outside)}</p>
                <ul className="insp-pgrid">
                  {PARTS.filter((p) => !p.real === inside).map((p) => (
                    <li key={p.id}>
                      <button className={`${sel === p.id ? 'on' : ''} ${isTarget(p.id) ? 'hot' : ''}`} onClick={() => fly(p.id)} aria-pressed={sel === p.id}
                        aria-label={`${pick(lang, p.name)}. ${t(lang, 'inspFly')}`}>
                        <span>{pick(lang, p.name)}</span>{isTarget(p.id) && <i title={pick(lang, TXT.target)} />}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>

          <section>
            <h3>{pick(lang, TXT.full)}</h3>
            <div className="insp-accs">
              {SPECS.map((sec) => (
                <details key={sec.id} className="insp-acc" {...({ name: 'insp-spec' } as object)}>
                  <summary>{pick(lang, sec.title)}</summary>
                  {rows(sec.rows)}
                </details>
              ))}
            </div>
          </section>

          <p className="insp-src">{pick(lang, SOURCE)}</p>
          </div>
          <div className="insp-doc">
            <a href={DATASHEET_URL} target="_blank" rel="noopener noreferrer">
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"><path d="M4 1.5h7l3.5 3.5v11.5H4z" /><path d="M11 1.5V5h3.5M6.5 11.5h5M6.5 14h3" /></svg>
              {t(lang, 'inspPdf')} <span aria-hidden="true">↗</span>
            </a>
            <a href={MAKER_URL} target="_blank" rel="noopener noreferrer">{t(lang, 'inspMaker')} <span aria-hidden="true">↗</span></a>
          </div>
        </aside>
      </div>
    </dialog>
  );
}
