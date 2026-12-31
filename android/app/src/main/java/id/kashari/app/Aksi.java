package id.kashari.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.widget.Toast;
import java.io.IOException;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Tombol di widget: segarkan, centang, dan tampilkan saldo. */
public class Aksi extends BroadcastReceiver {
    @Override public void onReceive(Context c0, Intent i) {
        final Context c = c0.getApplicationContext(); final Uri u = i.getData(); if (u == null || u.getHost() == null) return;
        final PendingResult hasil = goAsync();
        new Thread(() -> {
            try {
                switch (u.getHost()) {
                    case "segarkan": Sinkron.kirimIde(c); if (!(Sinkron.kirim(c) && Sinkron.ambil(c))) { Widget.gambarSemua(c); pesan(c, "Belum bisa diperbarui. Periksa internet."); } break;
                    case "centang": ubah(c, u.getPathSegments().get(0), u.getPathSegments().get(1), "1".equals(u.getLastPathSegment()), false); break;
                    case "tambah": ubah(c, "rutinitas", u.getLastPathSegment(), true, true); break;
                    case "saldo": saldo(c); break;
                    default: break;
                }
            } finally { hasil.finish(); }
        }).start();
    }
    /** "tambah" menambah satu pada rutinitas berjumlah, dan mencentangnya begitu targetnya tercapai. */
    private static void ubah(Context c, String jenis, String id, boolean selesai, boolean tambah) {
        Simpan s = new Simpan(c);
        synchronized (Simpan.UBAH) {
        JSONObject d = s.data(); if (d == null) return;
        if (!d.optBoolean("aktif", true)) { pesan(c, "Masa aktif habis. Pilih paket di aplikasi."); return; }
        try {
            JSONArray a = d.getJSONArray(jenis); int jumlah = 0;
            for (int k = 0; k < a.length(); k++) {
                JSONObject x = a.getJSONObject(k); if (!x.getString("id").equals(id) || x.optBoolean("selesai") == selesai) continue;
                if (tambah) { jumlah = Math.min(x.optInt("jumlah") + 1, x.optInt("target")); x.put("jumlah", jumlah); if (jumlah < x.optInt("target")) continue; }
                else if (x.optInt("target") > 1 && !selesai) x.put("jumlah", 0);
                x.put("selesai", selesai);
                if (jenis.equals("ide")) d.put("jumlah_ide", Math.max(0, d.optInt("jumlah_ide") + (selesai ? -1 : 1)));
                if (jenis.equals("tugas")) {
                    int n = selesai ? -1 : 1; d.put("jumlah", d.getInt("jumlah") + n);
                    if (!x.isNull("sisa") && x.getInt("sisa") < 0) d.put("terlambat", d.getInt("terlambat") + n);
                }
            }
            if (tambah && jumlah == 0) return; // sudah penuh
            s.data(d);
            JSONArray lama = s.antrean(), baru = new JSONArray();
            for (int k = 0; k < lama.length(); k++) if (!lama.getJSONObject(k).getString("id").equals(id)) baru.put(lama.getJSONObject(k));
            JSONObject x = new JSONObject().put("jenis", jenis).put("id", id).put("selesai", selesai).put("hari", d.getString("hari")); if (tambah) x.put("jumlah", jumlah);
            baru.put(x);
            s.antrean(baru);
        } catch (JSONException e) { return; }
        }
        Widget.gambarSemua(c); // tampil dulu, kirim kemudian
        if (jenis.equals("ide")) Sinkron.kirimIde(c); // idenya harus sampai lebih dulu daripada centangnya
        if (Sinkron.kirim(c)) { s.p.edit().putBoolean("gagal", false).commit(); Sinkron.nanti(c, "rapikan", 120); } else Sinkron.nanti(c, "kirim", 5);
        Widget.gambarSemua(c);
    }
    private static void saldo(Context c) {
        Simpan s = new Simpan(c);
        if (s.p.getLong("saldo_sampai", 0) > System.currentTimeMillis()) { s.p.edit().remove("saldo_sampai").remove("saldo").commit(); Widget.gambarSemua(c); return; }
        try {
            String h = Server.panggil(s.p.getString("url", ""), s.p.getString("kunci", ""), "widget_saldo", new JSONObject().put("p_token", s.p.getString("token", "")));
            if (h.isEmpty() || h.equals("null")) { s.putus(); Widget.gambarSemua(c); return; }
            s.p.edit().putLong("saldo", (long) Double.parseDouble(h)).putLong("saldo_sampai", System.currentTimeMillis() + 29000).commit();
            Widget.gambarSemua(c); Sinkron.tutupSaldo(c);
        } catch (IOException | JSONException | NumberFormatException e) { pesan(c, "Saldo belum bisa ditampilkan. Periksa internet."); }
    }
    static void pesan(Context c, String t) { new Handler(Looper.getMainLooper()).post(() -> Toast.makeText(c, t, Toast.LENGTH_LONG).show()); }
}
