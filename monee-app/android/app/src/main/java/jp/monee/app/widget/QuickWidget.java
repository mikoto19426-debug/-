package jp.monee.app.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.Toast;
import jp.monee.app.MainActivity;
import jp.monee.app.R;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.UUID;

/** ウィジェット②：ドットのひとこと＋いつもの（最大3つ）＋「0円でした」。
 *  押した記録は順番待ちに入り、アプリを開いたときに保存される。ウィジェットの数字はその場で先に反映する。 */
public class QuickWidget extends AppWidgetProvider {
    static final String ACT_FAV = "jp.monee.app.WIDGET_FAV", ACT_ZERO = "jp.monee.app.WIDGET_ZERO";
    static final int[] FAV_IDS = {R.id.w_fav0, R.id.w_fav1, R.id.w_fav2};

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        JSONObject s = WidgetStore.summary(c);
        for (int id : ids) m.updateAppWidget(id, build(c, s));
    }

    @Override
    public void onReceive(Context c, Intent i) {
        super.onReceive(c, i);
        String a = i.getAction();
        if (!ACT_FAV.equals(a) && !ACT_ZERO.equals(a)) return;
        try {
            JSONObject s = WidgetStore.summary(c);
            JSONObject t = s.optJSONObject("today");
            if (t == null) { t = new JSONObject(); t.put("spent", 0); t.put("count", 0); t.put("state", "none"); s.put("today", t); }
            JSONObject item = new JSONObject();
            item.put("id", "w" + UUID.randomUUID().toString().replace("-", "").substring(0, 16));
            item.put("date", WidgetStore.today());
            String msg;
            if (ACT_FAV.equals(a)) {
                JSONArray favs = s.optJSONArray("favs");
                JSONObject f = favs == null ? null : favs.optJSONObject(i.getIntExtra("index", -1));
                if (f == null) return;
                long amt = f.optLong("amount");
                item.put("type", "fav"); item.put("amount", amt); item.put("merchant", f.optString("merchant"));
                item.put("category", f.optString("category")); item.put("method", f.optString("method"));
                t.put("spent", t.optLong("spent") + amt); t.put("count", t.optInt("count") + 1); t.put("state", "spent");
                if (s.has("left") && !s.isNull("left")) s.put("left", s.optLong("left") - amt);
                s.put("spent", s.optLong("spent") + amt);
                msg = f.optString("merchant") + " " + WidgetStore.yen(amt) + " を記録しました";
            } else {
                if (t.optInt("count") > 0 || !"none".equals(t.optString("state"))) return;
                item.put("type", "zero");
                t.put("state", "zero");
                msg = "今日を「0円でした」にしました";
            }
            JSONObject dot = new JSONObject();
            dot.put("mood", "happy"); dot.put("text", "記録したよ！アプリを開くと同期するね。");
            s.put("dot", dot);
            WidgetStore.enqueue(c, item);
            WidgetStore.saveSummary(c, s.toString());
            WidgetStore.refreshAll(c);
            Toast.makeText(c, msg, Toast.LENGTH_SHORT).show();
        } catch (Exception e) {
            Toast.makeText(c, "記録できませんでした。アプリから記録してください", Toast.LENGTH_SHORT).show();
        }
    }

    static RemoteViews build(Context c, JSONObject s) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_quick);
        JSONObject dot = s.optJSONObject("dot");
        v.setImageViewResource(R.id.w_dot, WidgetStore.dotDrawable(dot == null ? "calm" : dot.optString("mood")));
        v.setTextViewText(R.id.w_text, dot == null ? "アプリを開くと、ここにいつもの記録が並ぶよ。" : dot.optString("text"));
        JSONArray favs = s.optJSONArray("favs");
        for (int k = 0; k < FAV_IDS.length; k++) {
            JSONObject f = favs == null ? null : favs.optJSONObject(k);
            if (f == null) { v.setViewVisibility(FAV_IDS[k], View.GONE); continue; }
            v.setViewVisibility(FAV_IDS[k], View.VISIBLE);
            v.setTextViewText(FAV_IDS[k], f.optString("label") + "\n" + WidgetStore.yen(f.optLong("amount")));
            Intent i = new Intent(c, QuickWidget.class).setAction(ACT_FAV).putExtra("index", k);
            v.setOnClickPendingIntent(FAV_IDS[k], PendingIntent.getBroadcast(c, 100 + k, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        JSONObject t = s.optJSONObject("today");
        boolean canZero = t != null && t.optInt("count") == 0 && "none".equals(t.optString("state"));
        v.setViewVisibility(R.id.w_zero, canZero ? View.VISIBLE : View.GONE);
        v.setOnClickPendingIntent(R.id.w_zero, PendingIntent.getBroadcast(c, 200, new Intent(c, QuickWidget.class).setAction(ACT_ZERO), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        Intent open = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        v.setOnClickPendingIntent(R.id.w_head, PendingIntent.getActivity(c, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }
}
