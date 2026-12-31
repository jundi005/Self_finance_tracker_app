package id.kashari.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.view.WindowInsets;
import android.widget.EditText;
import android.widget.TextView;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Kotak tulis ide di atas layar utama, tanpa membuka aplikasi. Satu baris menjadi satu ide. */
public class Tulis extends Activity {
    private EditText isi; private TextView simpan; private boolean selesai;
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); Simpan s = new Simpan(this);
        if (!s.terhubung()) { startActivity(new Intent(this, Hubungkan.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); finish(); return; }
        JSONObject d = s.data(); if (d != null && !d.optBoolean("aktif", true)) { Aksi.pesan(this, "Masa aktif habis. Pilih paket di aplikasi."); finish(); return; }
        setContentView(R.layout.tulis); View luar = findViewById(R.id.luar);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            luar.setOnApplyWindowInsetsListener((v, w) -> { android.graphics.Insets n = w.getInsets(WindowInsets.Type.ime() | WindowInsets.Type.systemBars()); v.setPadding(0, n.top, 0, n.bottom); return w; });
        }
        isi = findViewById(R.id.isi); simpan = findViewById(R.id.simpan);
        luar.setOnClickListener(v -> finish()); findViewById(R.id.lembar).setOnClickListener(v -> { }); findViewById(R.id.batal).setOnClickListener(v -> { isi.setText(""); finish(); }); simpan.setOnClickListener(v -> kirim());
        isi.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence t, int a, int c, int e) { }
            @Override public void onTextChanged(CharSequence t, int a, int c, int e) { }
            @Override public void afterTextChanged(Editable t) { label(); }
        });
        isi.setText(s.p.getString("draf", "")); isi.setSelection(isi.length()); label(); isi.requestFocus();
    }
    /** Yang belum sempat disimpan tidak hilang bila kotaknya tertutup. */
    @Override protected void onPause() { super.onPause(); if (isi != null) new Simpan(this).p.edit().putString("draf", selesai ? "" : isi.getText().toString()).apply(); }

    private static List<String> pecah(String t) { List<String> l = new ArrayList<>(); for (String x : t.split("\\r?\\n")) { String y = x.trim(); if (!y.isEmpty() && l.size() < 50) l.add(y.length() > 200 ? y.substring(0, 200) : y); } return l; }
    private void label() { int n = pecah(isi.getText().toString()).size(); simpan.setText(n > 1 ? "Simpan " + n + " ide" : "Simpan"); simpan.setEnabled(n > 0); simpan.setAlpha(n > 0 ? 1f : .5f); }
    private void kirim() {
        List<String> l = pecah(isi.getText().toString()); if (l.isEmpty() || selesai) return; selesai = true;
        final Context c = getApplicationContext(); Simpan s = new Simpan(c);
        synchronized (Simpan.UBAH) {
            try {
                JSONArray a = s.ide(); JSONObject d = s.data(); String tgl = LocalDate.now().toString(), jam = LocalTime.now().format(DateTimeFormatter.ofPattern("HH.mm", Locale.ROOT));
                for (String x : l) a.put(new JSONObject().put("id", UUID.randomUUID().toString()).put("judul", x).put("tgl", tgl).put("jam", jam));
                s.ide(a); if (d != null) { Sinkron.selipkan(d, a); s.data(d); }
            } catch (JSONException e) { selesai = false; return; }
        }
        Aksi.pesan(c, l.size() > 1 ? l.size() + " ide tersimpan" : "Ide tersimpan"); Widget.gambarSemua(c); finish();
        // Dikirim langsung, dan dijadwalkan juga supaya tetap terkirim bila internet mati atau aplikasi ditutup sistem.
        Sinkron.nanti(c, "ide", 20); new Thread(() -> Sinkron.kirimIde(c)).start();
    }
}
