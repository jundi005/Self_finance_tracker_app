import balasan from './balasan-bot.json';

export interface Bagian { id: string; judul: string; isi: string; kirim: string[]; catatan?: string }
/** Isi panduan bot. Balasannya diambil dari bot sungguhan lewat skrip uji, jadi tidak boleh ditulis tangan. */
export const BAGIAN: Bagian[] = [
  { id: 'pengeluaran', judul: 'Pengeluaran', isi: 'Tulis untuk apa, lalu berapa. Bila rekening tidak disebut, uangnya diambil dari Tunai.', kirim: ['makan siang 25rb', 'bensin 20.000'], catatan: 'Nominal boleh ditulis 25rb, 25k, 25.000, atau 1,5jt.' },
  { id: 'rekening', judul: 'Memilih rekening', isi: 'Tambahkan “pakai” atau “dari”, lalu nama rekeningnya persis seperti di aplikasi.', kirim: ['belanja sayur 60rb pakai Bank', 'pulsa 25rb dari GoPay'] },
  { id: 'budget', judul: 'Memilih budget atau kategori', isi: 'Bot menebak kategori dari kata yang Anda tulis. Untuk memastikan, tambahkan “kategori” atau “budget”, lalu namanya.', kirim: ['beli buku 40rb kategori Kebutuhan', 'sabun 15rb budget Kebutuhan pakai Bank', 'mainan 30rb kategori Hiburan'], catatan: 'Sisa budget disebutkan bila kategori itu punya budget bulan ini. Kategori baru dibuat di aplikasi, menu Budget dan kategori.' },
  { id: 'pemasukan', judul: 'Pemasukan', isi: 'Awali dengan “masuk” atau “terima”. Kata “gaji” langsung dikenali.', kirim: ['masuk 500rb jualan ke Bank', 'gaji 3jt ke Bank'] },
  { id: 'bisnis', judul: 'Uang usaha', isi: 'Sebut nama bisnis yang sudah Anda buat di aplikasi. Catatannya masuk ke bisnis itu, bukan ke pribadi.', kirim: ['bahan 45rb Bola Susu', 'masuk 200rb Bola Susu'] },
  { id: 'kemarin', judul: 'Catatan kemarin', isi: 'Lupa mencatat? Tambahkan “kemarin”.', kirim: ['sedekah 10rb kemarin'], catatan: 'Untuk tanggal yang lebih lama, catat dari aplikasi.' },
  { id: 'pindah', judul: 'Pindah saldo dan tarik tunai', isi: 'Uangnya hanya berpindah tempat, jadi tidak dihitung sebagai pengeluaran.', kirim: ['pindah 100rb dari Bank ke Tunai', 'tarik tunai 200rb dari Bank', 'isi GoPay 50rb dari Bank'] },
  { id: 'hutang', judul: 'Hutang dan piutang', isi: 'Hutang berarti Anda meminjam. Piutang berarti orang lain meminjam dari Anda.', kirim: ['hutang ke Hasan 100rb', 'hutang ke Ali 200rb ke Tunai besok', 'piutang Umar 50rb dari Bank', 'bayar hutang Hasan 30rb', 'terima piutang Umar 50rb', 'hutang'], catatan: 'Kata terakhir seperti besok, Jumat, atau tanggal 30 menjadi jatuh temponya.' },
  { id: 'tabungan', judul: 'Tabungan', isi: 'Buat tabungannya dulu di aplikasi. Setelah itu cukup sebut namanya.', kirim: ['nabung 50rb umrah', 'nabung 100rb dari Bank untuk dana darurat'], catatan: 'Jumlah yang sudah terkumpul tidak ditampilkan di chat. Mengambil tabungan hanya bisa dari aplikasi.' },
  { id: 'tugas', judul: 'Tugas atau to-do', isi: 'Awali dengan “tugas” atau “todo”. Keduanya sama. Tenggat dan nominal boleh ditambahkan.', kirim: ['tugas kirim laporan besok', 'todo beli sabun', 'tugas bayar listrik 150rb Jumat', 'tugas'], catatan: 'Tenggat yang dikenali: hari ini, besok, lusa, nama hari, dan tanggal 30.' },
  { id: 'selesai', judul: 'Menyelesaikan tugas', isi: 'Awali dengan “selesai”, lalu nama tugasnya. Sebagian namanya saja cukup.', kirim: ['selesai laporan', 'selesai bayar listrik'] },
  { id: 'ide', judul: 'Ide', isi: 'Awali dengan “ide”. Hasilnya ada di aplikasi, menu Produktivitas, tab Tugas.', kirim: ['ide konten reels adab di masjid'] },
  { id: 'saldo', judul: 'Melihat saldo', isi: 'Kirim satu kata saja.', kirim: ['saldo'] },
  { id: 'batal', judul: 'Membatalkan', isi: 'Kirim “batal” tepat setelah salah catat. Yang dibatalkan hanya catatan terakhir.', kirim: ['kopi 250rb', 'batal'], catatan: 'Catatan yang lebih lama diubah atau dihapus dari aplikasi.' },
];
export const balas = (t: string) => (balasan as Record<string, string>)[t] ?? '';
