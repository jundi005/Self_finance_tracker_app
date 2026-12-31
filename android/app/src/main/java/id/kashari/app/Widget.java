package id.kashari.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import android.os.Bundle;
import android.util.SizeF;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;

/** Enam widget dengan sumber data yang sama. */
public abstract class Widget extends AppWidgetProvider {
    public static class Besar extends Widget { }
    public static class Sedang extends Widget { }
    public static class Kecil extends Widget { }
    public static class Saldo extends Widget { }
    public static class Ide extends Widget { }
    public static class DaftarIde extends Widget { }
    private static final Class<?>[] SEMUA = { Besar.class, Sedang.class, Kecil.class, Saldo.class, Ide.class, DaftarIde.class };

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { for (int id : ids) gambar(c, m, id, getClass()); Sinkron.berkala(c); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle b) { gambar(c, m, id, getClass()); }
    @Override public void onDisabled(Context c) { if (!ada(c)) Sinkron.berhenti(c); }

    static boolean ada(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (Class<?> k : SEMUA) if (m.getAppWidgetIds(new ComponentName(c, k)).length > 0) return true;
        return false;
    }
    static void gambarSemua(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (Class<?> k : SEMUA) for (int id : m.getAppWidgetIds(new ComponentName(c, k))) gambar(c, m, id, k);
    }
    private static void gambar(Context c, AppWidgetManager m, int id, Class<?> k) {
        pasang(c, m, id, k);
        if (k == Besar.class || k == Sedang.class || k == DaftarIde.class) m.notifyAppWidgetViewDataChanged(id, R.id.daftar);
    }
    private static void pasang(Context c, AppWidgetManager m, int id, Class<?> k) {
        Bundle o = m.getAppWidgetOptions(id); Tampilan t = new Tampilan(c, k, id);
        if (Build.VERSION.SDK_INT >= 31) {
            ArrayList<SizeF> z = o.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES);
            if (z != null && !z.isEmpty()) {
                Map<SizeF, RemoteViews> peta = new HashMap<>(); for (SizeF s : z) if (peta.size() < 8) peta.put(s, t.buat(s.getHeight()));
                m.updateAppWidget(id, new RemoteViews(peta)); return;
            }
        }
        int tegak = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0), rebah = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
        if (tegak == 0) tegak = rebah = k == Besar.class ? 380 : 170;
        m.updateAppWidget(id, new RemoteViews(t.buat(rebah), t.buat(tegak)));
    }
}
