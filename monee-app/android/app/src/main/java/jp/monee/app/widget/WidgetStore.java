package jp.monee.app.widget;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** ウィジェット用のデータ置き場（端末の中だけ）。
 *  summary：アプリが書く要約。queue：ウィジェットで押した記録の順番待ち（アプリを開くと保存して消す）。 */
public final class WidgetStore {
    private static final String PREFS = "monee_widget";
    private WidgetStore() {}

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    public static String today() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()); }

    /** 要約を読む。日付が変わっていたら「今日」の数字は0に戻す（古い日の数字を今日として見せない）。 */
    public static JSONObject summary(Context c) {
        try {
            JSONObject s = new JSONObject(prefs(c).getString("summary", "{}"));
            if (!today().equals(s.optString("date"))) {
                JSONObject t = new JSONObject();
                t.put("spent", 0); t.put("count", 0); t.put("state", "none");
                s.put("today", t);
                s.put("date", today());
            }
            return s;
        } catch (Exception e) { return new JSONObject(); }
    }

    public static void saveSummary(Context c, String json) { prefs(c).edit().putString("summary", json).apply(); }

    public static JSONArray queue(Context c) {
        try { return new JSONArray(prefs(c).getString("queue", "[]")); } catch (Exception e) { return new JSONArray(); }
    }

    public static synchronized void enqueue(Context c, JSONObject item) {
        JSONArray q = queue(c); q.put(item);
        prefs(c).edit().putString("queue", q.toString()).apply();
    }

    /** 保存できた分だけ順番待ちから消す。 */
    public static synchronized void ack(Context c, java.util.Set<String> ids) {
        JSONArray q = queue(c), out = new JSONArray();
        for (int i = 0; i < q.length(); i++) { JSONObject o = q.optJSONObject(i); if (o != null && !ids.contains(o.optString("id"))) out.put(o); }
        prefs(c).edit().putString("queue", out.toString()).apply();
    }

    /** すべてのウィジェットを描き直す。 */
    public static void refreshAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (Class<?> k : new Class<?>[]{BudgetWidget.class, QuickWidget.class}) {
            int[] ids = m.getAppWidgetIds(new ComponentName(c, k));
            if (ids.length == 0) continue;
            Intent i = new Intent(c, k).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE).putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
            c.sendBroadcast(i);
        }
    }

    public static String yen(long v) { return (v < 0 ? "−" : "") + "¥" + String.format(Locale.JAPAN, "%,d", Math.abs(v)); }

    public static int dotDrawable(String mood) {
        if ("happy".equals(mood)) return jp.monee.app.R.drawable.dot_happy;
        if ("worried".equals(mood)) return jp.monee.app.R.drawable.dot_worried;
        return jp.monee.app.R.drawable.dot_calm;
    }
}
