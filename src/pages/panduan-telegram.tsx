import { Link } from 'react-router-dom';
import { BAGIAN, balas } from '../lib/contoh-bot.ts';
import { Halaman, Langkah } from './unduh.tsx';

const Chat = ({ kirim }: { kirim: string[] }) => <div className="flex flex-col gap-2 rounded-[22px] bg-inset p-4">{kirim.map((t, i) => <div key={t} className={`flex flex-col gap-2 ${i ? 'mt-2' : ''}`}>
  <p className="max-w-[88%] self-end rounded-2xl rounded-br-md bg-deep px-3.5 py-2.5 text-[15px] leading-[22px] [overflow-wrap:anywhere]"><span className="sr-only">Anda: </span>{t}</p>
  <p className="max-w-[92%] self-start whitespace-pre-line rounded-2xl rounded-bl-md bg-line px-3.5 py-2.5 text-[15px] leading-[22px] text-body [overflow-wrap:anywhere]"><span className="sr-only">Bot: </span>{balas(t)}</p></div>)}</div>;

export function PanduanTelegram() {
  return <Halaman lebar="max-w-[960px]" title="Mencatat lewat Telegram" sub="Semua contoh di bawah bisa langsung ditiru. Ganti kata, nominal, dan nama rekeningnya sesuai milik Anda.">
    <section className="card mt-7 !p-5 lg:!p-7"><h2 className="mb-4 text-xl">Menghubungkan bot</h2><Langkah items={[<>Di Kashari, buka <strong>Lainnya</strong>, lalu <strong>Telegram</strong>.</>, <>Tekan <strong>Hubungkan Telegram</strong>. Aplikasi Telegram terbuka.</>, <>Tekan <strong>Start</strong>. Bot membalas bahwa akun Anda sudah terhubung.</>]} /></section>
    <section className="card mt-4 !p-5 lg:!p-7"><h2 className="text-xl">Bentuk pesannya</h2><p className="mb-4 mt-1 text-body">Dua bagian pertama wajib. Sisanya hanya bila perlu.</p>
      <dl className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">{[['Untuk apa', 'beli buku'], ['Berapa', '40rb'], ['Kategori', 'kategori Kebutuhan'], ['Rekening', 'pakai Bank']].map(([a, b], i) => <div key={a} className={`rounded-2xl px-4 py-3 ${i < 2 ? 'bg-deep' : 'bg-inset'}`}><dt className={`text-sm ${i < 2 ? 'text-[#e4dcff]' : 'text-muted'}`}>{a}</dt><dd className="text-[17px] font-semibold">{b}</dd></div>)}</dl>
      <p className="mt-4 text-body">Digabung menjadi: <strong className="text-ink">beli buku 40rb kategori Kebutuhan pakai Bank</strong>. Satu pesan untuk satu catatan, huruf besar dan kecil sama saja.</p></section>
    <nav aria-label="Daftar isi" className="card mt-4 !p-5"><ol className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">{BAGIAN.map((x, i) => <li key={x.id}><a href={'#' + x.id} className="flex min-h-[44px] items-center gap-2.5"><span className="w-5 text-right text-muted">{i + 1}</span>{x.judul}</a></li>)}</ol></nav>
    {BAGIAN.map((x, i) => <section key={x.id} id={x.id} className="grid scroll-mt-6 items-start gap-5 pt-12 md:grid-cols-2 md:gap-10"><div><h2 className="text-2xl leading-8"><span className="text-muted">{i + 1}. </span>{x.judul}</h2><p className="mt-1.5 text-base leading-6 text-body">{x.isi}</p>{x.catatan && <p className="mt-4 rounded-2xl bg-inset px-4 py-3 text-body">{x.catatan}</p>}</div><Chat kirim={x.kirim} /></section>)}
    <section className="card mt-12 !p-5 lg:!p-7"><h2 className="mb-3 text-xl">Bila bot tidak mencatat</h2><dl className="flex flex-col gap-4 text-base leading-6 [&_dd]:text-body [&_dt]:font-semibold">
      <div><dt>“Akun Anda belum terhubung”</dt><dd>Hubungkan lagi dari aplikasi, menu Telegram.</dd></div>
      <div><dt>“Nominalnya belum jelas”</dt><dd>Tambahkan rb atau titik, misalnya 25rb atau 25.000. Bot sengaja bertanya supaya nomor HP atau nomor rumah tidak tercatat sebagai uang.</dd></div>
      <div><dt>“Saldo rekening itu tidak cukup”</dt><dd>Muncul saat memindahkan uang atau menabung lebih dari saldo. Kirim “saldo” untuk memeriksanya.</dd></div>
      <div><dt>Rekening atau kategorinya salah</dt><dd>Balas “batal”, lalu kirim lagi dengan nama rekening atau kategorinya.</dd></div></dl></section>
    <p className="mt-8"><Link to="/panduan">Kembali ke panduan utama</Link></p>
  </Halaman>;
}
