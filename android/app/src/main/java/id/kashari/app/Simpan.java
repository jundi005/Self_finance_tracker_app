package id.kashari.app;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Isi widget terakhir dan kunci sambungan, hanya di penyimpanan pribadi aplikasi ini. */
final class Simpan {
    /** Dipegang sebentar saat mengubah data dan antrean, tidak pernah selama menunggu internet. */
    static final Object UBAH = new Object();
    final SharedPreferences p;
    Simpan(Context c) { p = c.getSharedPreferences("widget", Context.MODE_PRIVATE); }

    boolean terhubung() { return p.getString("token", null) != null; }
    JSONObject data() { try { return new JSONObject(p.getString("data", "")); } catch (JSONException e) { return null; } }
    void data(JSONObject d) { p.edit().putString("data", d.toString()).commit(); }
    JSONArray antrean() { try { return new JSONArray(p.getString("antrean", "[]")); } catch (JSONException e) { return new JSONArray(); } }
    void antrean(JSONArray a) { p.edit().putString("antrean", a.toString()).commit(); }
    /** Ide yang belum sampai ke server. */
    JSONArray ide() { try { return new JSONArray(p.getString("ide", "[]")); } catch (JSONException e) { return new JSONArray(); } }
    void ide(JSONArray a) { p.edit().putString("ide", a.toString()).commit(); }
    void putus() { p.edit().clear().commit(); }
}
