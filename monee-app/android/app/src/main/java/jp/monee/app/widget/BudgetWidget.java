package jp.monee.app.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import jp.monee.app.MainActivity;
import jp.monee.app.R;
import org.json.JSONObject;

/** ウィジェット①：今月の残り予算とドット。押すとアプリが開く。 */
public class BudgetWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        JSONObject s = WidgetStore.summary(c);
        for (int id : ids) m.updateAppWidget(id, build(c, s));
    }

    static RemoteViews build(Context c, JSONObject s) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_budget);
        JSONObject dot = s.optJSONObject("dot");
        v.setImageViewResource(R.id.w_dot, WidgetStore.dotDrawable(dot == null ? "calm" : dot.optString("mood")));
        JSONObject t = s.optJSONObject("today");
        String todayLine = t == null ? "" : "今日 " + WidgetStore.yen(t.optLong("spent")) + "・" + t.optInt("count") + "件" + ("zero".equals(t.optString("state")) ? "（0円の日）" : "");
        v.setTextViewText(R.id.w_today, todayLine);
        if (!s.has("left") || s.isNull("left")) {
            v.setTextViewText(R.id.w_label, s.has("v") ? "今月の支出" : "monee.");
            v.setTextViewText(R.id.w_amount, s.has("v") ? WidgetStore.yen(s.optLong("spent")) : "アプリを開いてね");
            v.setViewVisibility(R.id.w_bar, View.GONE);
        } else {
            long left = s.optLong("left"), budget = Math.max(1, s.optLong("budget"));
            boolean over = left < 0;
            v.setTextViewText(R.id.w_label, over ? "予算オーバー" : "今月の残り");
            v.setTextViewText(R.id.w_amount, WidgetStore.yen(Math.abs(left)));
            v.setTextColor(R.id.w_amount, c.getColor(over ? R.color.w_danger : R.color.w_text));
            v.setViewVisibility(R.id.w_bar, View.VISIBLE);
            v.setProgressBar(R.id.w_bar, 100, (int) Math.min(100, Math.max(0, (budget - left) * 100 / budget)), false);
        }
        Intent open = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }
}
