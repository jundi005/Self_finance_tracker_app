import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { waLabel, waLink } from '../lib/format.ts';
import { useAuth } from '../state/auth.tsx';
import { Brand, Icon } from '../ui/kit.tsx';

const DOCS: Record<'privasi' | 'ketentuan', [string, [string, string][]]> = {
  privasi: ['Kebijakan privasi', [
    ['Data yang disimpan', 'Nama, email, foto profil bila diunggah, catatan keuangan, hutang piutang, rutinitas, tugas, ide, foto struk, dan bukti transfer yang Anda masukkan. Bila Telegram dihubungkan, kami juga menyimpan ID chat dan nama Telegram Anda. Bila notifikasi dinyalakan, kami menyimpan alamat notifikasi perangkat itu. Bila widget HP dihubungkan, kami menyimpan nama HP dan waktu terakhir dipakai.'],
    ['Untuk apa data dipakai', 'Data dipakai untuk menampilkan catatan Anda, mengirim pengingat yang Anda nyalakan, dan mengurus langganan. Kami tidak menjual data Anda dan tidak memasang iklan.'],
    ['Siapa yang bisa melihat', 'Setiap akun hanya bisa membuka datanya sendiri. Halaman admin menampilkan nama, email, masa aktif, bukti transfer langganan, dan kapan aplikasi terakhir dibuka, bukan catatan keuangan atau foto struk. Pengelola yang memegang akses database secara teknis bisa membukanya, dan hanya melakukannya bila diperlukan untuk memperbaiki gangguan.'],
    ['Pihak lain yang terlibat', 'Data disimpan di Supabase dan aplikasi dijalankan di Vercel. Email akun dan langganan dikirim lewat Resend. Pesan bot melewati Telegram. Notifikasi HP dikirim terenkripsi lewat layanan browser Anda, misalnya Google, Apple, atau Mozilla. Pesan bantuan dan konfirmasi pembayaran melewati WhatsApp.'],
    ['Hak Anda', 'Anda bisa mengunduh semua data atau menghapus akun kapan saja dari menu Profil dan keamanan. Setelah dihapus, data tidak bisa dikembalikan dari aplikasi. Salinan cadangan database bisa tersisa sampai masa simpannya habis. Kami menyimpan sidik satu arah dari email Anda dan tanggal akhir masa gratis, supaya masa gratis tidak diulang.'],
  ]],
  ketentuan: ['Ketentuan layanan', [
    ['Layanan', 'Kashari membantu mencatat keuangan dan kegiatan Anda. Aplikasi ini bukan bank, tidak menyimpan uang Anda, dan tidak memberi nasihat keuangan.'],
    ['Masa gratis dan langganan', 'Akun baru mendapat masa gratis yang tertera di halaman utama. Setelah itu, Anda memilih paket untuk terus mencatat. Langganan tidak diperpanjang otomatis.'],
    ['Pembayaran', 'Pembayaran dilakukan lewat transfer dan dikonfirmasi dengan mengirim buktinya. Paket aktif setelah admin memeriksa bukti pembayaran. Bila ada salah bayar, hubungi admin.'],
    ['Setelah masa aktif habis', 'Data Anda tetap tersimpan, bisa dilihat, dan bisa diunduh. Anda tidak bisa menambah atau mengubah catatan sampai paket diperpanjang.'],
    ['Tanggung jawab Anda', 'Jaga kerahasiaan kata sandi Anda dan periksa kembali catatan yang penting. Jangan memakai layanan ini untuk hal yang melanggar hukum atau mengganggu pengguna lain.'],
    ['Perubahan', 'Bila harga atau ketentuan berubah, perubahan berlaku untuk pembayaran berikutnya, bukan untuk paket yang sudah dibayar.'],
  ]],
};
export function Legal({ page }: { page: 'privasi' | 'ketentuan' }) {
  const { app } = useAuth(); const [title, items] = DOCS[page];
  useEffect(() => { document.title = `${title} | Kashari`; window.scrollTo(0, 0); }, [title]);
  return <main className="mx-auto w-full max-w-[720px] px-5 py-8"><Link to="/" className="flex min-h-[44px] items-center gap-2 font-semibold text-ink"><Icon name="back" size={18} /><Brand size={28} className="text-[17px]" /></Link><h1 className="mt-6 text-[32px] leading-10">{title}</h1>{items.map(([h, t]) => <section key={h} className="mt-7"><h2 className="text-xl">{h}</h2><p className="mt-2 text-base leading-[26px] text-body">{t}</p></section>)}<p className="mt-9 text-base text-body">Ada pertanyaan? <a href={waLink(app.whatsapp, 'Assalamu’alaikum, saya ingin bertanya soal ' + title.toLowerCase() + '.')} target="_blank" rel="noopener noreferrer">WhatsApp {waLabel(app.whatsapp)}</a></p></main>;
}
