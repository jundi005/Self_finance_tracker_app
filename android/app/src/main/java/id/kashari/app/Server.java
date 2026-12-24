package id.kashari.app;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/** Memanggil fungsi database Kashari. */
final class Server {
    static boolean alamatSah(String u) {
        if (u == null) return false;
        if (BuildConfig.DEBUG && u.startsWith("http://10.0.2.2:")) return true;
        return u.matches("https://[a-z0-9]{10,40}\\.supabase\\.co");
    }
    static String panggil(String alamat, String kunci, String fungsi, JSONObject isi) throws IOException {
        if (!alamatSah(alamat)) throw new IOException("alamat");
        HttpURLConnection c = (HttpURLConnection) new URL(alamat + "/rest/v1/rpc/" + fungsi).openConnection();
        try {
            c.setConnectTimeout(4000); c.setReadTimeout(4000); c.setInstanceFollowRedirects(false);
            c.setRequestMethod("POST"); c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json"); c.setRequestProperty("apikey", kunci);
            if (kunci.startsWith("eyJ")) c.setRequestProperty("Authorization", "Bearer " + kunci);
            c.getOutputStream().write(isi.toString().getBytes(StandardCharsets.UTF_8));
            int k = c.getResponseCode();
            if (k / 100 != 2) throw new IOException("kode " + k);
            ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[8192];
            try (InputStream i = c.getInputStream()) { for (int n; (n = i.read(b)) > 0; ) { o.write(b, 0, n); if (o.size() > 500000) throw new IOException("besar"); } }
            return o.toString("UTF-8").trim();
        } finally { c.disconnect(); }
    }
}
