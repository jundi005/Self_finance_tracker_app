package id.kashari.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

/** Tanpa tampilan. Meneruskan sentuhan pada baris widget: centang dan tambah ke Aksi, nama ke aplikasi. */
public class Tekan extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); Uri u = getIntent().getData();
        if (u != null && "w".equals(u.getScheme())) sendBroadcast(new Intent(this, Aksi.class).setData(u).addFlags(Intent.FLAG_RECEIVER_FOREGROUND));
        else if (u != null && u.toString().startsWith(getString(R.string.situs) + "/")) startActivity(new Intent(this, Buka.class).setAction(Intent.ACTION_VIEW).setData(u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        finish();
    }
}
