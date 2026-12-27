package id.kashari.app;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.IOException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.ReentrantLock;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Mengirim centang yang tertunda, lalu mengambil isi terbaru. */
public class Sinkron extends Worker {
    private static final ReentrantLock GILIR = new ReentrantLock();
    public Sinkron(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }

    @NonNull @Override public Result doWork() {
        if (getTags().contains("tutup-saldo")) { Widget.gambarSemua(getApplicationContext()); return Result.success(); }
        boolean ok = kirim(getApplicationContext()) && ambil(getApplicationContext());
        return ok || getRunAttemptCount() > 4 ? Result.success() : Result.retry();
    }

    /** true bila tidak ada lagi yang tertunda. */
    static boolean kirim(Context c) {
        // Bila sedang ada kiriman lain, centang ini menunggu di antrean dan dikirim oleh jadwal berikutnya.
        if (!GILIR.tryLock()) return false;
        try {
            Simpan s = new Simpan(c); if (!s.terhubung()) return true;
            boolean habis = false;
            while (true) {
                JSONArray a = s.antrean(); JSONObject x = a.optJSONObject(0); if (x == null) break;
                try {
                    boolean hitung = x.has("jumlah"); JSONObject o = new JSONObject().put("p_token", s.p.getString("token", "")).put("p_id", x.getString("id")).put("p_hari", x.getString("hari"));
                    if (hitung) o.put("p_jumlah", x.getInt("jumlah")); else o.put("p_jenis", x.getString("jenis")).put("p_selesai", x.getBoolean("selesai"));
                    String h = Server.panggil(s.p.getString("url", ""), s.p.getString("kunci", ""), hitung ? "widget_jumlah" : "widget_centang", o);
                    if (h.contains("putus")) { s.putus(); break; }
                    if (h.contains("habis")) habis = true;
                } catch (IOException e) { s.p.edit().putBoolean("gagal", true).commit(); return false; } catch (JSONException e) { /* catatan rusak, dilewati */ }
                // Bisa sudah diganti pengguna saat sedang dikirim; hanya yang sama persis yang dihapus.
                synchronized (Simpan.UBAH) {
                    JSONArray baru = s.antrean(), sisa = new JSONArray(); boolean dibuang = false;
                    for (int i = 0; i < baru.length(); i++) { JSONObject y = baru.optJSONObject(i); if (!dibuang && y != null && y.toString().equals(x.toString())) dibuang = true; else sisa.put(y); }
                    s.antrean(sisa);
                }
            }
            if (habis) ambil(c); // centangnya ditolak, kembalikan ke keadaan sebenarnya
            return true;
        } finally { GILIR.unlock(); }
    }
    static boolean ambil(Context c) {
        GILIR.lock();
        try {
            Simpan s = new Simpan(c); if (!s.terhubung()) { Widget.gambarSemua(c); return true; }
            boolean ok = false;
            try {
                String h = Server.panggil(s.p.getString("url", ""), s.p.getString("kunci", ""), "widget_data", new JSONObject().put("p_token", s.p.getString("token", "")));
                if (h.isEmpty() || h.equals("null")) s.putus();
                else { JSONObject d = new JSONObject(h); synchronized (Simpan.UBAH) { if (s.antrean().length() == 0) s.data(d); } s.p.edit().putLong("waktu", System.currentTimeMillis()).putBoolean("gagal", false).commit(); }
                ok = true;
            } catch (IOException | JSONException e) { s.p.edit().putBoolean("gagal", true).commit(); }
            Widget.gambarSemua(c); return ok;
        } finally { GILIR.unlock(); }
    }

    private static Constraints internet() { return new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build(); }
    /** Tiap 30 menit selama ada widget. */
    static void berkala(Context c) {
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("berkala", ExistingPeriodicWorkPolicy.KEEP, new PeriodicWorkRequest.Builder(Sinkron.class, 30, TimeUnit.MINUTES).setConstraints(internet()).build());
    }
    static void berhenti(Context c) { WorkManager.getInstance(c).cancelUniqueWork("berkala"); }
    static void nanti(Context c, String nama, long detik) {
        WorkManager.getInstance(c).enqueueUniqueWork(nama, ExistingWorkPolicy.REPLACE, new OneTimeWorkRequest.Builder(Sinkron.class).setInitialDelay(detik, TimeUnit.SECONDS).setConstraints(internet()).build());
    }
    /** Sesudah aplikasi dibuka, tugasnya mungkin berubah: segarkan setelah 1 dan 5 menit. */
    static void setelahDibuka(Context c) { if (Widget.ada(c) && new Simpan(c).terhubung()) { nanti(c, "buka1", 60); nanti(c, "buka5", 300); } }
    static void tutupSaldo(Context c) {
        WorkManager.getInstance(c).enqueueUniqueWork("tutup-saldo", ExistingWorkPolicy.REPLACE, new OneTimeWorkRequest.Builder(Sinkron.class).addTag("tutup-saldo").setInitialDelay(30, TimeUnit.SECONDS).build());
    }
}
