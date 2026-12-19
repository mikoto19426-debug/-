import Foundation

/// アプリとウィジェットで共有するデータ置き場（App Group の UserDefaults）。
/// アプリのターゲットと、ウィジェット（MoneeWidgetExtension）の両方に入れる。
/// Android の WidgetStore.java と同じ考え方：
///   summary … アプリが書く要約（残り予算・お知らせ・いつもの・今日の状態）
///   queue   … ウィジェットで押した記録の順番待ち。アプリを開くと保存して消す。
enum MoneeShared {
    /// Xcode の「Signing & Capabilities」→「App Groups」で、アプリとウィジェットの両方に同じ名前を付ける。
    static let group = "group.jp.monee.app"
    static var defaults: UserDefaults? { UserDefaults(suiteName: group) }

    static func today() -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = .current
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: Date())
    }

    /// 要約を読む。日付が変わっていたら「今日」の数字は0に戻す。
    static func summary() -> [String: Any] {
        guard let s = defaults?.string(forKey: "summary"),
              let d = s.data(using: .utf8),
              var o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] else { return [:] }
        if (o["date"] as? String) != today() {
            o["today"] = ["spent": 0, "count": 0, "state": "none"]
            o["date"] = today()
        }
        return o
    }

    static func saveSummary(_ o: [String: Any]) {
        if let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) {
            defaults?.set(s, forKey: "summary")
        }
    }

    static func queue() -> [[String: Any]] {
        guard let s = defaults?.string(forKey: "queue"), let d = s.data(using: .utf8),
              let a = (try? JSONSerialization.jsonObject(with: d)) as? [[String: Any]] else { return [] }
        return a
    }

    private static func saveQueue(_ q: [[String: Any]]) {
        if let d = try? JSONSerialization.data(withJSONObject: q), let s = String(data: d, encoding: .utf8) {
            defaults?.set(s, forKey: "queue")
        }
    }

    static func ack(_ ids: Set<String>) { saveQueue(queue().filter { !ids.contains(($0["id"] as? String) ?? "") }) }

    private static func newId() -> String { "w" + UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(16).lowercased() }

    private static func int(_ v: Any?) -> Int { (v as? NSNumber)?.intValue ?? Int("\(v ?? 0)") ?? 0 }

    /// ウィジェットで「いつもの」を押したとき。順番待ちに入れ、ウィジェットの数字は先に反映する。
    static func recordFav(_ index: Int) {
        var s = summary()
        guard let favs = s["favs"] as? [[String: Any]], index >= 0, index < favs.count else { return }
        let f = favs[index]; let amt = int(f["amount"])
        var q = queue()
        q.append(["id": newId(), "type": "fav", "amount": amt, "merchant": f["merchant"] ?? "", "category": f["category"] ?? "", "method": f["method"] ?? "", "date": today()])
        saveQueue(q)
        var t = (s["today"] as? [String: Any]) ?? [:]
        t["spent"] = int(t["spent"]) + amt; t["count"] = int(t["count"]) + 1; t["state"] = "spent"
        s["today"] = t
        if s["left"] != nil && !(s["left"] is NSNull) { s["left"] = int(s["left"]) - amt }
        s["spent"] = int(s["spent"]) + amt
        s["note"] = ["tone": "info", "text": "記録しました。アプリを開くと同期します。"]
        saveSummary(s)
    }

    /// ウィジェットで「0円でした」を押したとき（今日まだ何も記録していないときだけ）。
    static func recordZero() {
        var s = summary()
        var t = (s["today"] as? [String: Any]) ?? [:]
        guard int(t["count"]) == 0, (t["state"] as? String ?? "none") == "none" else { return }
        var q = queue()
        q.append(["id": newId(), "type": "zero", "date": today()])
        saveQueue(q)
        t["state"] = "zero"; s["today"] = t
        s["note"] = ["tone": "info", "text": "0円の日にしました。アプリを開くと同期します。"]
        saveSummary(s)
    }

    static func yen(_ v: Int) -> String {
        let f = NumberFormatter(); f.numberStyle = .decimal; f.locale = Locale(identifier: "ja_JP")
        return (v < 0 ? "−" : "") + "¥" + (f.string(from: NSNumber(value: abs(v))) ?? "\(abs(v))")
    }
}
