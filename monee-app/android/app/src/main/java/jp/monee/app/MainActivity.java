package jp.monee.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import jp.monee.app.widget.MoneeWidgetPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MoneeWidgetPlugin.class); // ウィジェットとの橋渡し（JS 側は src/widget-bridge.js）
        super.onCreate(savedInstanceState);
    }
}
