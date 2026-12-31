package id.kashari.app;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Paint;
import android.net.Uri;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Menyusun tampilan widget dari data yang tersimpan. */
final class Tampilan {
    private final Context c; private final Class<?> jenis; private final int id; private final Simpan s; private final JSONObject d; private final String situs, paket;
    Tampilan(Context c, Class<?> jenis, int id) { this.c = c; this.jenis = jenis; this.id = id; s = new Simpan(c); d = s.data(); situs = c.getString(R.string.situs); paket = c.getPackageName(); }

    RemoteViews buat(float tinggi) { return jenis == Widget.Kecil.class ? kecil() : jenis == Widget.Saldo.class ? saldo() : jenis == Widget.Ide.class ? ide() : jenis == Widget.DaftarIde.class ? daftarIde() : daftar(tinggi, jenis == Widget.Besar.class); }

    private PendingIntent buka(String alamat) {
        Intent i = new Intent(c, Buka.class).setAction(Intent.ACTION_VIEW).setData(Uri.parse(situs + alamat)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
    private PendingIntent aksi(String u) { return PendingIntent.getBroadcast(c, 0, new Intent(c, Aksi.class).setData(Uri.parse("w://" + u)).addFlags(Intent.FLAG_RECEIVER_FOREGROUND), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }
    private PendingIntent hubungkan() { return PendingIntent.getActivity(c, 0, new Intent(c, Hubungkan.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }

    private String ringkas() {
        if (d == null) return "Memuat…";
        if (s.p.getBoolean("gagal", false)) return "Diperbarui terakhir " + new SimpleDateFormat("HH.mm", Locale.ROOT).format(new Date(s.p.getLong("waktu", 0)));
        if (!d.optBoolean("aktif", true)) return "Masa aktif habis";
        int n = d.optInt("jumlah"), t = d.optInt("terlambat");
        return n == 0 ? "Tidak ada yang tersisa" : n + " belum selesai" + (t > 0 ? ", " + t + " terlambat" : "");
    }
    /** Selisih hari sejak data diambil, supaya "Besok" tidak basi saat HP lama tanpa internet. */
    private int geser() { try { return (int) Math.max(0, ChronoUnit.DAYS.between(LocalDate.parse(d.optString("hari")), LocalDate.now())); } catch (RuntimeException e) { return 0; } }
    private String tenggat(JSONObject x) {
        if (x.isNull("sisa")) return ""; int n = x.optInt("sisa") - geser();
        return n < 0 ? "Lewat " + -n + " hari" : n == 0 ? "Hari ini" : n == 1 ? "Besok" : n + " hari lagi";
    }

    private RemoteViews daftar(float tinggi, boolean besar) {
        RemoteViews v = new RemoteViews(paket, R.layout.w_daftar);
        // Peluncur sering memakai ulang tampilan lama, jadi setiap bagian harus selalu disebut: tampil atau tidak.
        boolean ada = s.terhubung();
        v.setViewVisibility(R.id.kepala, ada ? View.VISIBLE : View.GONE); v.setViewVisibility(R.id.daftar, ada ? View.VISIBLE : View.GONE); v.setViewVisibility(R.id.tengah, ada ? View.GONE : View.VISIBLE);
        v.setViewVisibility(R.id.logo_tengah, ada ? View.GONE : View.VISIBLE); v.setViewVisibility(R.id.hubungkan, ada ? View.GONE : View.VISIBLE);
        if (!ada) {
            v.setViewVisibility(R.id.catat, View.GONE);
            v.setTextViewText(R.id.tengah_judul, "Hubungkan ke akun Anda"); v.setTextViewText(R.id.tengah_isi, "Agar tugas Anda tampil di sini");
            v.setOnClickPendingIntent(R.id.hubungkan, hubungkan()); v.setOnClickPendingIntent(R.id.latar, hubungkan());
            return v;
        }
        v.setTextViewText(R.id.ringkas, ringkas());
        v.setOnClickPendingIntent(R.id.judul, buka("/produktivitas")); v.setOnClickPendingIntent(R.id.latar, buka("/produktivitas"));
        v.setOnClickPendingIntent(R.id.segarkan, aksi("segarkan")); v.setOnClickPendingIntent(R.id.tambah, buka("/produktivitas?form=tugas&jenis=tugas"));
        boolean tombol = besar && tinggi >= 230; v.setViewVisibility(R.id.catat, tombol ? View.VISIBLE : View.GONE); v.setOnClickPendingIntent(R.id.catat, buka("/beranda?form=transaksi"));
        // Isi daftarnya diberikan oleh Daftar, supaya bisa digulir.
        v.setRemoteAdapter(R.id.daftar, new Intent(c, Daftar.class).setData(Uri.parse("daftar://" + (besar ? "besar" : "sedang") + "/" + id)));
        v.setPendingIntentTemplate(R.id.daftar, PendingIntent.getActivity(c, 0, new Intent(c, Tekan.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)));
        if (d != null && isi("tugas").isEmpty() && (!besar || isi("rutinitas").isEmpty())) {
            v.setViewVisibility(R.id.daftar, View.GONE); v.setViewVisibility(R.id.tengah, View.VISIBLE);
            v.setTextViewText(R.id.tengah_judul, "Semua tugas selesai"); v.setTextViewText(R.id.tengah_isi, "Tekan tambah untuk mencatat yang baru");
        }
        return v;
    }
    /** Semua baris di dalam daftar: tugas, lalu rutinitas hari ini. */
    static List<RemoteViews> semuaBaris(Context c, boolean besar) {
        Tampilan t = new Tampilan(c, besar ? Widget.Besar.class : Widget.Sedang.class, 0); List<RemoteViews> l = new ArrayList<>();
        List<JSONObject> tugas = t.isi("tugas"), rutin = besar ? t.isi("rutinitas") : new ArrayList<>();
        for (JSONObject x : tugas) l.add(t.baris(x, "tugas"));
        if (rutin.isEmpty()) return l;
        if (tugas.isEmpty()) l.add(new RemoteViews(t.paket, R.layout.w_kosong));
        int sudah = 0; for (JSONObject x : rutin) if (x.optBoolean("selesai")) sudah++;
        RemoteViews j = new RemoteViews(t.paket, R.layout.w_bagian); j.setTextViewText(R.id.bagian, "Rutinitas hari ini, " + sudah + " dari " + rutin.size()); l.add(j);
        // Yang belum selesai didahulukan, urut jam.
        for (JSONObject x : rutin) if (!x.optBoolean("selesai")) l.add(t.baris(x, "rutinitas"));
        for (JSONObject x : rutin) if (x.optBoolean("selesai")) l.add(t.baris(x, "rutinitas"));
        return l;
    }
    private List<JSONObject> isi(String k) { List<JSONObject> l = new ArrayList<>(); JSONArray a = d == null ? null : d.optJSONArray(k); for (int i = 0; a != null && i < a.length(); i++) if (a.optJSONObject(i) != null) l.add(a.optJSONObject(i)); return l; }

    /** Baris di dalam daftar hanya boleh menitipkan alamat; yang menjalankannya adalah Tekan. */
    private static Intent titip(String u) { return new Intent().setData(Uri.parse(u)); }
    private RemoteViews baris(JSONObject x, String macam) {
        boolean on = x.optBoolean("selesai"); String nama = x.optString("nama"), id = x.optString("id"), kanan = macam.equals("tugas") ? (on ? "Selesai" : tenggat(x)) : macam.equals("ide") ? (on ? "Selesai" : kapan(x)) : x.isNull("jam") ? "" : x.optString("jam");
        Intent ubah = titip(situs + "/produktivitas?" + (macam.equals("ide") ? "tab=ide&" : "") + "form=" + macam + "-ubah&id=" + Uri.encode(id));
        int target = x.optInt("target");
        if (!on && target > 1) { // rutinitas berjumlah: ditambah satu per satu
            RemoteViews v = new RemoteViews(paket, R.layout.w_hitung);
            v.setTextViewText(R.id.nama, nama); v.setTextViewText(R.id.kanan, x.optInt("jumlah") + " dari " + target);
            v.setContentDescription(R.id.tambah, "Tambah satu: " + nama);
            v.setOnClickFillInIntent(R.id.tambah, titip("w://tambah/" + id)); v.setOnClickFillInIntent(R.id.nama, ubah);
            return v;
        }
        boolean lewat = !on && kanan.startsWith("Lewat");
        RemoteViews v = new RemoteViews(paket, on ? R.layout.w_baris_selesai : R.layout.w_baris);
        v.setTextViewText(R.id.nama, nama); if (on) v.setInt(R.id.nama, "setPaintFlags", Paint.STRIKE_THRU_TEXT_FLAG | Paint.ANTI_ALIAS_FLAG);
        v.setTextViewText(R.id.kanan, lewat ? "" : kanan); if (!on) v.setTextViewText(R.id.lewat, lewat ? kanan : "");
        v.setContentDescription(R.id.kotak, (on ? "Batalkan centang: " : "Tandai selesai: ") + nama);
        v.setOnClickFillInIntent(R.id.kotak, titip("w://centang/" + macam + "/" + id + "/" + (on ? "0" : "1"))); v.setOnClickFillInIntent(R.id.nama, ubah);
        return v;
    }

    private PendingIntent tulis() { return s.terhubung() ? PendingIntent.getActivity(c, 0, new Intent(c, Tulis.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT) : hubungkan(); }
    /** Satu baris: menekan di mana saja langsung membuka kotak tulis. */
    private RemoteViews ide() {
        RemoteViews v = new RemoteViews(paket, R.layout.w_ide); boolean ada = s.terhubung();
        v.setTextViewText(R.id.isi, ada ? "Tulis ide…" : "Hubungkan akun"); v.setViewVisibility(R.id.tambah, ada ? View.VISIBLE : View.GONE);
        v.setContentDescription(R.id.latar, ada ? "Tulis ide" : "Hubungkan akun"); v.setOnClickPendingIntent(R.id.latar, tulis());
        return v;
    }
    private RemoteViews daftarIde() {
        RemoteViews v = new RemoteViews(paket, R.layout.w_daftar_ide); boolean ada = s.terhubung(); int n = d == null ? 0 : d.optInt("jumlah_ide");
        v.setTextViewText(R.id.ringkas, !ada ? "Belum terhubung" : d == null ? "Memuat…" : !d.optBoolean("aktif", true) ? "Masa aktif habis" : n == 0 ? "Belum ada ide" : n + " belum diolah");
        v.setTextViewText(R.id.isi, ada ? "Tulis ide…" : "Hubungkan akun"); v.setOnClickPendingIntent(R.id.tulis, tulis()); v.setContentDescription(R.id.tulis, ada ? "Tulis ide" : "Hubungkan akun");
        v.setOnClickPendingIntent(R.id.judul, ada ? buka("/produktivitas?tab=ide") : hubungkan()); v.setOnClickPendingIntent(R.id.latar, ada ? buka("/produktivitas?tab=ide") : hubungkan());
        v.setViewVisibility(R.id.segarkan, ada ? View.VISIBLE : View.GONE); v.setOnClickPendingIntent(R.id.segarkan, aksi("segarkan"));
        boolean isi = ada && !isi("ide").isEmpty(); v.setViewVisibility(R.id.daftar, isi ? View.VISIBLE : View.GONE); v.setViewVisibility(R.id.kosong, isi ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.kosong, ada ? "Ide yang Anda tulis tampil di sini" : "Agar ide Anda tampil di sini");
        v.setRemoteAdapter(R.id.daftar, new Intent(c, Daftar.class).setData(Uri.parse("daftar://ide/" + id)));
        v.setPendingIntentTemplate(R.id.daftar, PendingIntent.getActivity(c, 0, new Intent(c, Tekan.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)));
        return v;
    }
    static List<RemoteViews> semuaIde(Context c) { Tampilan t = new Tampilan(c, Widget.DaftarIde.class, 0); List<RemoteViews> l = new ArrayList<>(); for (JSONObject x : t.isi("ide")) l.add(t.baris(x, "ide")); return l; }
    private static String kapan(JSONObject x) {
        try { LocalDate t = LocalDate.parse(x.optString("tgl")); long n = ChronoUnit.DAYS.between(t, LocalDate.now()); return n <= 0 ? x.optString("jam") : n == 1 ? "Kemarin" : t.getDayOfMonth() + " " + BULAN[t.getMonthValue() - 1]; } catch (RuntimeException e) { return ""; }
    }
    private static final String[] BULAN = { "Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des" };

    private RemoteViews kecil() {
        RemoteViews v = new RemoteViews(paket, R.layout.w_kecil); boolean ada = s.terhubung();
        v.setViewVisibility(R.id.tambah, ada ? View.VISIBLE : View.GONE); v.setOnClickPendingIntent(R.id.tambah, buka("/produktivitas?form=tugas&jenis=tugas"));
        v.setOnClickPendingIntent(R.id.latar, ada ? buka("/produktivitas") : hubungkan());
        int n = d == null ? 0 : d.optInt("jumlah"), t = d == null ? 0 : d.optInt("terlambat");
        v.setViewVisibility(R.id.angka, ada ? View.VISIBLE : View.GONE); v.setTextViewText(R.id.angka, d == null ? "…" : String.valueOf(n));
        v.setTextViewText(R.id.isi, ada ? "tugas belum selesai" : "Tekan untuk menghubungkan akun");
        v.setViewVisibility(R.id.lewat, ada && t > 0 ? View.VISIBLE : View.GONE); v.setTextViewText(R.id.lewat, t + " terlambat");
        return v;
    }
    private RemoteViews saldo() {
        RemoteViews v = new RemoteViews(paket, R.layout.w_saldo); boolean ada = s.terhubung(), tampak = ada && s.p.getLong("saldo_sampai", 0) > System.currentTimeMillis();
        v.setViewVisibility(R.id.mata, ada ? View.VISIBLE : View.GONE); v.setOnClickPendingIntent(R.id.mata, aksi("saldo")); v.setImageViewResource(R.id.mata, tampak ? R.drawable.i_mata_tutup : R.drawable.i_mata);
        v.setContentDescription(R.id.mata, tampak ? "Sembunyikan saldo" : "Tampilkan saldo");
        long n = s.p.getLong("saldo", 0);
        v.setTextViewText(R.id.angka, !ada ? "Belum terhubung" : tampak ? (n < 0 ? "−" : "") + "Rp" + String.format(Locale.US, "%,d", Math.abs(n)).replace(',', '.') : "Rp ••••••");
        v.setTextViewText(R.id.catat, ada ? "Catat" : "Hubungkan"); v.setOnClickPendingIntent(R.id.catat, ada ? buka("/beranda?form=transaksi") : hubungkan());
        v.setOnClickPendingIntent(R.id.latar, ada ? buka("/rekening") : hubungkan());
        return v;
    }
}
