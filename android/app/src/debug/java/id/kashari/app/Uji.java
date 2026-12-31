package id.kashari.app;

import android.app.Activity;
import android.appwidget.AppWidgetHost;
import android.appwidget.AppWidgetHostView;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.util.SizeF;
import android.widget.LinearLayout;
import java.util.ArrayList;
import java.util.Collections;

/** Layar utama tiruan yang memasang semua widget sungguhan. */
public class Uji extends Activity {
    private AppWidgetHost host;
    @Override protected void onCreate(Bundle b) { super.onCreate(b); host = new AppWidgetHost(getApplicationContext(), 77); tampil(getIntent()); }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); tampil(i); }
    @Override protected void onStart() { super.onStart(); host.startListening(); }
    @Override protected void onStop() { super.onStop(); host.stopListening(); }
    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private void tampil(Intent i) {
        if (i.hasExtra("diam")) return; // widget yang sudah terpasang dibiarkan, seperti di layar utama HP
        LinearLayout v = new LinearLayout(this); v.setOrientation(LinearLayout.VERTICAL); v.setBackgroundColor(Color.rgb(102, 119, 79)); v.setPadding(dp(16), dp(48), dp(16), 0);
        if (i.getIntExtra("hal", 1) == 1) v.addView(pasang(Widget.Besar.class, 358, i.getIntExtra("t", 420)));
        else if (i.getIntExtra("hal", 1) == 3) { v.addView(pasang(Widget.Ide.class, 358, 72)); v.addView(pasang(Widget.DaftarIde.class, 358, i.getIntExtra("t", 260))); }
        else { v.addView(pasang(Widget.Sedang.class, 358, 190)); LinearLayout h = new LinearLayout(this); h.addView(pasang(Widget.Kecil.class, 171, 171)); h.addView(pasang(Widget.Saldo.class, 171, 171)); v.addView(h); }
        setContentView(v);
    }
    private AppWidgetHostView pasang(Class<?> k, int w, int t) {
        AppWidgetManager m = AppWidgetManager.getInstance(this); SharedPreferences p = getSharedPreferences("uji", MODE_PRIVATE); int id = p.getInt(k.getName(), 0);
        Bundle o = new Bundle(); o.putInt("appWidgetMinWidth", w); o.putInt("appWidgetMaxWidth", w); o.putInt("appWidgetMinHeight", t); o.putInt("appWidgetMaxHeight", t);
        if (Build.VERSION.SDK_INT >= 31) o.putParcelableArrayList("appWidgetSizes", new ArrayList<>(Collections.singletonList(new SizeF(w, t))));
        if (id == 0) { id = host.allocateAppWidgetId(); Log.i("UJI", k.getSimpleName() + " terpasang " + m.bindAppWidgetIdIfAllowed(id, new ComponentName(this, k), o)); p.edit().putInt(k.getName(), id).apply(); }
        AppWidgetHostView v = host.createView(getApplicationContext(), id, m.getAppWidgetInfo(id)); v.setPadding(0, 0, 0, 0); m.updateAppWidgetOptions(id, o);
        LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(dp(w), dp(t)); l.setMargins(0, 0, w < 200 ? dp(16) : 0, dp(16)); v.setLayoutParams(l); return v;
    }
}
