package id.kashari.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.widget.ProgressBar;
import android.widget.TextView;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Menghubungkan widget ke akun. Aplikasi membuat rahasia, hanya sidiknya yang dikirim ke website.
 * Website mengembalikan kode sekali pakai, yang hanya bisa ditukar oleh pemegang rahasia itu.
 */
public class Hubungkan extends Activity {
    @Override protected void onCreate(Bundle b) { super.onCreate(b); terima(getIntent()); }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); terima(i); }

    private void terima(Intent i) {
        Uri u = i.getData(); Simpan s = new Simpan(this);
        if (u == null || !"kashari".equals(u.getScheme())) { mulai(s); return; }
        setContentView(R.layout.hubungkan);
        String rahasia = s.p.getString("rahasia", null), tanda = s.p.getString("tanda", null); boolean baru = System.currentTimeMillis() - s.p.getLong("diminta", 0) < 15 * 60000;
        String kode = i.getStringExtra("kode"), url = i.getStringExtra("url"), kunci = i.getStringExtra("kunci");
        s.p.edit().remove("rahasia").remove("tanda").remove("diminta").commit();
        if (rahasia == null || tanda == null || !baru || !tanda.equals(i.getStringExtra("s")) || kode == null || kunci == null || !Server.alamatSah(url)) { gagal("Permintaan sudah tidak berlaku. Tekan Hubungkan akun di widget sekali lagi."); return; }
        new Thread(() -> {
            String token = null; boolean putus = false;
            try { String h = Server.panggil(url, kunci, "widget_claim", new JSONObject().put("p_code", kode).put("p_verifier", rahasia)); if (h.matches("\"[0-9a-f]{64}\"")) token = h.substring(1, 65); }
            catch (IOException | JSONException e) { putus = true; }
            if (token == null) { String t = putus ? "Belum terhubung. Periksa internet, lalu ulangi dari widget." : "Kode sudah tidak berlaku. Tekan Hubungkan akun di widget sekali lagi."; runOnUiThread(() -> gagal(t)); return; }
            s.p.edit().clear().putString("token", token).putString("url", url).putString("kunci", kunci).commit();
            Sinkron.ambil(getApplicationContext()); if (Widget.ada(getApplicationContext())) Sinkron.berkala(getApplicationContext());
            runOnUiThread(() -> { Aksi.pesan(getApplicationContext(), "Widget terhubung."); finishAndRemoveTask(); });
        }).start();
    }
    private void mulai(Simpan s) {
        String rahasia = acak(32), tanda = acak(16), nama = Build.MODEL.toLowerCase().startsWith(Build.MANUFACTURER.toLowerCase()) ? Build.MODEL : Build.MANUFACTURER + " " + Build.MODEL;
        s.p.edit().putString("rahasia", rahasia).putString("tanda", tanda).putLong("diminta", System.currentTimeMillis()).commit();
        startActivity(new Intent(this, Buka.class).setAction(Intent.ACTION_VIEW).setData(Uri.parse(getString(R.string.situs) + "/widget?c=" + sidik(rahasia) + "&s=" + tanda + "&n=" + Uri.encode(nama))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        finish();
    }
    private void gagal(String t) {
        ((ProgressBar) findViewById(R.id.putar)).setVisibility(View.GONE); ((TextView) findViewById(R.id.status)).setText(t);
        View b = findViewById(R.id.tutup); b.setVisibility(View.VISIBLE); b.setOnClickListener(v -> finishAndRemoveTask());
    }
    private static String acak(int n) { byte[] b = new byte[n]; new SecureRandom().nextBytes(b); return hex(b); }
    private static String sidik(String t) { try { return hex(MessageDigest.getInstance("SHA-256").digest(t.getBytes(StandardCharsets.UTF_8))); } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); } }
    private static String hex(byte[] b) { StringBuilder s = new StringBuilder(); for (byte x : b) s.append(String.format("%02x", x)); return s.toString(); }
}
