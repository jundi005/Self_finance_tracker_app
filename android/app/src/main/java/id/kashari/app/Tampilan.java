package id.kashari.app;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Paint;
import android.net.Uri;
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
    private static final int BARIS = 40;
    private final Context c; private final Class<?> jenis; private final Simpan s; private final JSONObject d; private final String situs, paket;
    Tampilan(Context c, Class<?> jenis) { this.c = c; this.jenis = jenis; s = new Simpan(c); d = s.data(); situs = c.getString(R.string.situs); paket = c.getPackageName(); }

    RemoteViews buat(float tinggi) { return jenis == Widget.Kecil.class ? kecil() : jenis == Widget.Saldo.class ? saldo() : daftar(tinggi, jenis == Widget.Besar.class); }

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
        v.removeAllViews(R.id.daftar);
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
        List<JSONObject> tugas = isi("tugas"), rutin = besar ? isi("rutinitas") : new ArrayList<>();
        float ruang = tinggi - 24 - 40 - 4 - (tombol ? 50 : 0); // bantalan, kepala, jarak, tombol
        int nT = tugas.size(), nR = rutin.size(), muat = Math.max(1, (int) (ruang / BARIS));
        if (nR > 0 && ruang >= 32 + 2 * BARIS) { muat = (int) ((ruang - 32) / BARIS); int jatah = Math.max(1, Math.round(muat * 0.6f)); nT = Math.min(nT, Math.max(jatah, muat - nR)); nR = Math.min(nR, muat - nT); }
        else { if (nR > 0 && nT == 0 && ruang >= 32 + BARIS) nR = Math.min(nR, (int) ((ruang - 32) / BARIS)); else nR = 0; nT = Math.min(nT, muat); }
        for (int i = 0; i < nT; i++) v.addView(R.id.daftar, baris(tugas.get(i), "tugas"));
        if (tugas.isEmpty() && nR > 0) { RemoteViews k = new RemoteViews(paket, R.layout.w_kosong); v.addView(R.id.daftar, k); if (nR > 1) nR--; }
        if (nR > 0) {
            int sudah = 0; for (JSONObject x : rutin) if (x.optBoolean("selesai")) sudah++;
            RemoteViews j = new RemoteViews(paket, R.layout.w_bagian); j.setTextViewText(R.id.bagian, "Rutinitas hari ini, " + sudah + " dari " + rutin.size()); v.addView(R.id.daftar, j);
            // Yang belum selesai didahulukan, urut jam.
            List<JSONObject> urut = new ArrayList<>(); for (JSONObject x : rutin) if (!x.optBoolean("selesai")) urut.add(x); for (JSONObject x : rutin) if (x.optBoolean("selesai")) urut.add(x);
            for (int i = 0; i < nR; i++) v.addView(R.id.daftar, baris(urut.get(i), "rutinitas"));
        }
        if (d != null && nT == 0 && nR == 0) {
            v.setViewVisibility(R.id.daftar, View.GONE); v.setViewVisibility(R.id.tengah, View.VISIBLE);
            v.setTextViewText(R.id.tengah_judul, "Semua tugas selesai"); v.setTextViewText(R.id.tengah_isi, "Tekan tambah untuk mencatat yang baru");
        }
        return v;
    }
    private List<JSONObject> isi(String k) { List<JSONObject> l = new ArrayList<>(); JSONArray a = d == null ? null : d.optJSONArray(k); for (int i = 0; a != null && i < a.length(); i++) if (a.optJSONObject(i) != null) l.add(a.optJSONObject(i)); return l; }

    private RemoteViews baris(JSONObject x, String macam) {
        boolean on = x.optBoolean("selesai"); String nama = x.optString("nama"), id = x.optString("id"), kanan = macam.equals("tugas") ? (on ? "Selesai" : tenggat(x)) : x.isNull("jam") ? "" : x.optString("jam");
        boolean lewat = !on && kanan.startsWith("Lewat");
        RemoteViews v = new RemoteViews(paket, on ? R.layout.w_baris_selesai : R.layout.w_baris);
        v.setTextViewText(R.id.nama, nama); if (on) v.setInt(R.id.nama, "setPaintFlags", Paint.STRIKE_THRU_TEXT_FLAG | Paint.ANTI_ALIAS_FLAG);
        v.setTextViewText(R.id.kanan, lewat ? "" : kanan); if (!on) v.setTextViewText(R.id.lewat, lewat ? kanan : "");
        v.setContentDescription(R.id.kotak, (on ? "Batalkan centang: " : "Tandai selesai: ") + nama);
        v.setOnClickPendingIntent(R.id.kotak, aksi("centang/" + macam + "/" + id + "/" + (on ? "0" : "1")));
        v.setOnClickPendingIntent(R.id.nama, buka("/produktivitas?form=" + macam + "-ubah&id=" + Uri.encode(id)));
        return v;
    }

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
