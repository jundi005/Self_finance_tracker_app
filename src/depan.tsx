import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { AuthProvider, FALLBACK_APP } from './state/auth.tsx';
import { Landing } from './pages/landing.tsx';
import { hargaOf } from './lib/harga.ts';
import { tanya } from './lib/tanya.ts';

/** Isi halaman depan sebagai HTML jadi, supaya langsung tampil dan terbaca Google. */
export const html = () => renderToString(<AuthProvider><StaticRouter location="/"><Landing /></StaticRouter></AuthProvider>);
export const faq = () => tanya(FALLBACK_APP);
export const harga = hargaOf(FALLBACK_APP);
