import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App.tsx';
import { diam } from './lib/muat.ts';

createRoot(document.getElementById('root')!).render(<App />);
if (import.meta.env.PROD && 'serviceWorker' in navigator) window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
// Setelah pembaruan aplikasi, berkas lama sudah tidak ada. Muat ulang sekali agar versi baru terpakai.
window.addEventListener('vite:preloadError', () => { if (diam.aktif) return; const k = 'sft_muat', t = Number(sessionStorage.getItem(k) ?? 0); if (Date.now() - t > 10000) { sessionStorage.setItem(k, String(Date.now())); location.reload(); } });
