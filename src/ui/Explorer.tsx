import { useEffect, useRef, useState } from 'react';
import type { Engine, SimState } from '../sim/engine.ts';
import { t } from '../i18n.ts';

// Grid Explorer: the 3D substation model (public/explorer, a plain three.js page) opened over the map, under the site header.
// It loads only when opened. The header's theme and GridGuard switches drive it; its own GridGuard changes come back here.
// Messages are accepted only from the site's own origin. (Not checked against the iframe's window: on a real click WebKit
// hands the message a different window object than iframe.contentWindow, so that check dropped the ← Map message.)
export function ExplorerOverlay({ s, engine, onClose }: { s: SimState; engine: Engine; onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const guard = s.mode === 'after';
  const [src] = useState(() => `./explorer/index.html?embed=1&theme=${s.theme}&gg=${guard ? 1 : 0}`); // first state only; later changes are messages
  const send = () => frame.current?.contentWindow?.postMessage({ type: 'gx', theme: s.theme, gg: guard }, location.origin);
  useEffect(send, [s.theme, guard]);
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== location.origin) return;
      if (e.data?.type === 'gx-close') onClose();
      if (e.data?.type === 'gx-gg' && typeof e.data.on === 'boolean') engine.setMode(e.data.on ? 'after' : 'before');
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('message', onMsg); addEventListener('keydown', onKey);
    return () => { removeEventListener('message', onMsg); removeEventListener('keydown', onKey); };
  }, [engine, onClose]);
  return (
    <div className="gxov" role="dialog" aria-modal="true" aria-label={t(s.lang, 'gxTitle')}>
      <iframe ref={frame} src={src} aria-label={t(s.lang, 'gxTitle')} onLoad={() => { send(); frame.current?.focus(); }} />
    </div>
  );
}
