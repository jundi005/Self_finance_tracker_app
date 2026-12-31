package id.kashari.app;

import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import java.util.ArrayList;
import java.util.List;

/** Memberi isi daftar tugas dan rutinitas kepada layar utama, satu baris demi satu baris. */
public class Daftar extends RemoteViewsService {
    @Override public RemoteViewsFactory onGetViewFactory(Intent i) { return new Isi(getApplicationContext(), i.getData() == null ? "" : String.valueOf(i.getData().getHost())); }

    private static final class Isi implements RemoteViewsFactory {
        private final Context c; private final String jenis; private List<RemoteViews> baris = new ArrayList<>();
        Isi(Context c, String jenis) { this.c = c; this.jenis = jenis; }
        @Override public void onCreate() { }
        @Override public void onDataSetChanged() { baris = jenis.equals("ide") ? Tampilan.semuaIde(c) : Tampilan.semuaBaris(c, jenis.equals("besar")); }
        @Override public void onDestroy() { }
        @Override public int getCount() { return baris.size(); }
        @Override public RemoteViews getViewAt(int n) { List<RemoteViews> b = baris; return n < b.size() ? b.get(n) : getLoadingView(); }
        @Override public RemoteViews getLoadingView() { return new RemoteViews(c.getPackageName(), R.layout.w_tunggu); }
        @Override public int getViewTypeCount() { return 6; } // baris, selesai, hitung, bagian, kosong, tunggu
        @Override public long getItemId(int n) { return n; }
        @Override public boolean hasStableIds() { return true; }
    }
}
