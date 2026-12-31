import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { waLabel, waLink } from '../lib/format.ts';
import { APK } from '../lib/tanya.ts';
import { useAuth } from '../state/auth.tsx';
import { Brand, Icon } from '../ui/kit.tsx';

export const Halaman = ({ title, sub, children, lebar = 'max-w-[760px]' }: { title: string; sub: string; children: ReactNode; lebar?: string }) => {
  const { app, session } = useAuth();
  useEffect(() => { document.title = title.includes('Kashari') ? title : `${title} | Kashari`; if (!location.hash) window.scrollTo(0, 0); }, [title]);
  return <main className={`mx-auto w-full px-5 pb-16 pt-6 ${lebar}`}><Link to={session ? '/lainnya' : '/'} className="flex min-h-[44px] w-fit items-center gap-2 font-semibold text-ink"><Icon name="back" size={18} /><Brand size={28} className="text-[17px]" /></Link><h1 className="mt-6 text-[32px] leading-10 lg:text-[40px] lg:leading-[48px]">{title}</h1><p className="mt-2 max-w-[640px] text-[17px] leading-7 text-body">{sub}</p>{children}<p className="mt-10 text-base text-body">Masih bingung? <a href={waLink(app.whatsapp, 'Assalamu’alaikum, saya butuh bantuan soal Kashari.')} target="_blank" rel="noopener noreferrer">WhatsApp {waLabel(app.whatsapp)}</a></p></main>;
};
export const Langkah = ({ items }: { items: ReactNode[] }) => <ol className="flex flex-col gap-3">{items.map((x, i) => <li key={i} className="flex gap-3 text-base leading-6"><span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-active text-sm font-semibold text-link">{i + 1}</span><span className="pt-0.5 text-body [&_strong]:font-semibold [&_strong]:text-ink">{x}</span></li>)}</ol>;

export function Unduh() {
  const ios = /iPhone|iPad/.test(navigator.userAgent);
  const android = <section className="card mt-7 !p-5 lg:!p-7"><h2 className="text-xl">Android</h2><p className="mb-4 mt-1 text-body">Versi {APK.nama}, kurang dari 1 MB, untuk Android 8 ke atas. Isinya selalu mengikuti versi terbaru website.</p><a href={APK.berkas} download="Kashari.apk" className="btn mb-5 w-full sm:w-fit sm:px-8">Unduh Kashari.apk</a>
    <Langkah items={[<>Tekan <strong>Unduh Kashari.apk</strong>. Bila browser memperingatkan soal berkas, pilih <strong>Tetap unduh</strong>. Peringatan itu muncul untuk semua aplikasi di luar Play Store.</>, <>Buka berkasnya dari notifikasi unduhan atau folder Download.</>, <>Bila diminta, izinkan browser <strong>memasang aplikasi dari sumber ini</strong>, lalu tekan <strong>Instal</strong>.</>, <>Buka Kashari dan masuk dengan akun yang sama. Google Chrome perlu terpasang di HP Anda.</>, <>Untuk memperbarui, unduh dan pasang lagi di atas yang lama. Bila diminta, masuk sekali lagi. Data Anda tidak hilang.</>]} /></section>;
  const iphone = <section className="card mt-4 !p-5 lg:!p-7"><h2 className="text-xl">iPhone dan iPad</h2><p className="mb-4 mt-1 text-body">Tidak perlu mengunduh. Kashari dipasang dari Safari.</p><Langkah items={[<>Buka Kashari di <strong>Safari</strong>.</>, <>Tekan tombol <strong>Bagikan</strong>, lalu pilih <strong>Tambah ke Layar Utama</strong>.</>, <>Buka dari ikon yang baru. Notifikasi bisa dinyalakan dari menu Profil dan keamanan.</>]} /></section>;
  return <Halaman title="Pasang Kashari di HP" sub="Buka lebih cepat, dapat pengingat, dan di Android ada widget untuk layar utama.">{ios ? <>{iphone}{android}</> : <>{android}{iphone}</>}
    <section className="mt-8 flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:gap-8"><img src="/gambar/widget-besar.webp" alt="Widget Kashari berisi tugas dan rutinitas" width={620} height={727} loading="lazy" className="h-auto w-[240px] shrink-0" /><div><h2 className="mb-3 text-xl">Memasang widget Android</h2><Langkah items={[<>Tekan lama layar utama HP, lalu pilih <strong>Widget</strong>.</>, <>Cari <strong>Kashari</strong> dan pilih ukurannya. Ada enam pilihan, termasuk <strong>Tulis ide</strong>.</>, <>Tekan <strong>Hubungkan akun</strong> di widget itu, lalu setujui di aplikasi.</>]} /></div></section>
    <p className="mt-8"><Link to="/panduan">Baca panduan lengkap</Link></p></Halaman>;
}
