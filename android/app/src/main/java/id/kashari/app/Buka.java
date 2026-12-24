package id.kashari.app;

import android.os.Bundle;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** Membuka website Kashari sebagai aplikasi. */
public class Buka extends LauncherActivity {
    @Override protected void onCreate(Bundle b) { super.onCreate(b); Widget.gambarSemua(this); Sinkron.setelahDibuka(this); }
}
