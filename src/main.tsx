import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './App.tsx';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

// cache the app for repeat visits and the venue's Wi-Fi (production only)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
// warm up the 3D meter in the background on desktop, unless the visitor asked to save data
const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
if (matchMedia('(min-width: 1024px)').matches && !conn?.saveData) {
  const idle = (window as Window & { requestIdleCallback?: (f: () => void) => void }).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 2500));
  addEventListener('load', () => idle(() => { import('./ui/Meter3D.ts'); }));
}
