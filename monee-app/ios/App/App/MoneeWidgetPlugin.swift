import Foundation
import Capacitor
import WidgetKit

/// JS（monee-app/src/widget-bridge.js）から呼ばれる。Android の MoneeWidgetPlugin.java と同じ呼び方。
/// save：要約を保存してウィジェットを描き直す／getQueue：順番待ちを渡す／ack：保存できた分を消す。
@objc(MoneeWidgetPlugin)
public class MoneeWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "MoneeWidgetPlugin"
    public let jsName = "MoneeWidget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getQueue", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ack", returnType: CAPPluginReturnPromise),
    ]

    @objc func save(_ call: CAPPluginCall) {
        guard let json = call.getString("json") else { call.reject("json がありません"); return }
        MoneeShared.defaults?.set(json, forKey: "summary")
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    @objc func getQueue(_ call: CAPPluginCall) {
        call.resolve(["items": MoneeShared.queue()])
    }

    @objc func ack(_ call: CAPPluginCall) {
        let ids = Set(call.getArray("ids", String.self) ?? [])
        MoneeShared.ack(ids)
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }
}
