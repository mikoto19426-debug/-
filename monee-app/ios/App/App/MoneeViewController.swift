import UIKit
import Capacitor

/// アプリ専用のプラグイン（ウィジェットとの橋渡し）を登録するための画面。Main.storyboard から使う。
class MoneeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(MoneeWidgetPlugin())
    }
}
