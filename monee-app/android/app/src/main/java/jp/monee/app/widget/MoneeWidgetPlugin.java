package jp.monee.app.widget;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import java.util.HashSet;
import java.util.Set;

/** JS（src/widget-bridge.js）から呼ばれる。save：要約を保存して描き直す／getQueue：順番待ちを渡す／ack：保存できた分を消す。 */
@CapacitorPlugin(name = "MoneeWidget")
public class MoneeWidgetPlugin extends Plugin {
    @PluginMethod
    public void save(PluginCall call) {
        String json = call.getString("json");
        if (json == null) { call.reject("json がありません"); return; }
        WidgetStore.saveSummary(getContext(), json);
        WidgetStore.refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void getQueue(PluginCall call) {
        try {
            JSObject r = new JSObject();
            r.put("items", new JSArray(WidgetStore.queue(getContext()).toString()));
            call.resolve(r);
        } catch (Exception e) { call.reject("順番待ちを読めませんでした"); }
    }

    @PluginMethod
    public void ack(PluginCall call) {
        try {
            JSONArray a = call.getArray("ids", new JSArray());
            Set<String> ids = new HashSet<>();
            for (int i = 0; i < a.length(); i++) ids.add(a.getString(i));
            WidgetStore.ack(getContext(), ids);
            call.resolve();
        } catch (Exception e) { call.reject("消せませんでした"); }
    }
}
