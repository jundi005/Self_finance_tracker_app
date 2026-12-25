// Dijalankan setelah vite build. index.html = halaman depan yang sudah berisi, app.html = kerangka untuk halaman lain.
import fs from 'node:fs'; import path from 'node:path'; import { build } from 'vite';
const out = 'node_modules/.depan'; await build({ logLevel: 'error', build: { ssr: 'src/depan.tsx', outDir: out, emptyOutDir: true } });
const m = await import(path.resolve(out, 'depan.js')), kosong = fs.readFileSync('dist/index.html', 'utf8'), situs = 'https://self-finance-tracker-two.vercel.app';
const sampai = m.harga.until ? { priceValidUntil: m.harga.until } : {};
const data = { '@context': 'https://schema.org', '@graph': [
  { '@type': 'WebApplication', name: 'Kashari', url: situs + '/', applicationCategory: 'FinanceApplication', operatingSystem: 'Android, iOS, Web', inLanguage: 'id', description: 'Aplikasi catatan keuangan pribadi dan bisnis berbahasa Indonesia.', offers: [{ '@type': 'Offer', name: 'Bulanan', price: m.harga.month, ...sampai, priceCurrency: 'IDR' }, { '@type': 'Offer', name: 'Tahunan', price: m.harga.year, ...sampai, priceCurrency: 'IDR' }] },
  { '@type': 'FAQPage', mainEntity: m.faq().map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })) } ] };
if (!kosong.includes('<div id="root"></div>')) throw new Error('kerangka berubah');
fs.writeFileSync('dist/app.html', kosong.replace('</head>', '<meta name="robots" content="noindex" /></head>'));
fs.writeFileSync('dist/index.html', kosong.replace('</head>', `<link rel="canonical" href="${situs}/" /><link rel="preload" as="image" href="/gambar/beranda.webp" fetchpriority="high" /><script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script></head>`).replace('<div id="root"></div>', () => `<div id="root">${m.html()}</div>`));
// Halaman umum lain: judul dan keterangan sendiri untuk hasil pencarian.
for (const [n, t, d] of [['panduan', 'Panduan Kashari: dari daftar sampai widget', 'Cara memakai Kashari dengan gambar: mencatat transaksi, budget, hutang, Telegram, laporan, dan widget Android.'], ['panduan-telegram', 'Panduan bot Telegram Kashari: contoh pesan dan balasannya', 'Contoh pesan untuk mencatat pengeluaran, memilih rekening dan budget, pindah saldo, hutang, tabungan, tugas, dan ide lewat Telegram.'], ['unduh', 'Pasang Kashari di Android dan iPhone', 'Unduh aplikasi Android Kashari dan pasang widget tugas dan saldo di layar utama.']])
  fs.writeFileSync(`dist/${n}.html`, kosong.replace(/<title>.*?<\/title>/, `<title>${t}</title>`).replace(/(name="description" content=")[^"]*/, `$1${d}`).replace(/(property="og:title" content=")[^"]*/, `$1${t}`).replace(/(property="og:description" content=")[^"]*/, `$1${d}`).replace('</head>', `<link rel="canonical" href="${situs}/${n}" /></head>`));
console.log('halaman depan siap', (fs.statSync('dist/index.html').size / 1024).toFixed(0) + ' KB'); process.exit(0);
