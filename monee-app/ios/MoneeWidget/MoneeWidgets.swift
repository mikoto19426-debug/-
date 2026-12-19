import WidgetKit
import SwiftUI
import AppIntents

// MARK: - データ（MoneeShared.swift の要約を読む）

struct MoneeEntry: TimelineEntry {
    let date: Date
    let s: [String: Any]
    var hasData: Bool { s["v"] != nil }
    var noteText: String { (s["note"] as? [String: Any])?["text"] as? String ?? "アプリを開くと、ここにいつもの記録が並びます。" }
    var left: Int? { (s["left"] as? NSNumber)?.intValue }
    var budget: Int { (s["budget"] as? NSNumber)?.intValue ?? 0 }
    var spent: Int { (s["spent"] as? NSNumber)?.intValue ?? 0 }
    var today: [String: Any] { s["today"] as? [String: Any] ?? [:] }
    var todaySpent: Int { (today["spent"] as? NSNumber)?.intValue ?? 0 }
    var todayCount: Int { (today["count"] as? NSNumber)?.intValue ?? 0 }
    var todayState: String { today["state"] as? String ?? "none" }
    var favs: [[String: Any]] { Array((s["favs"] as? [[String: Any]] ?? []).prefix(3)) }
}

struct MoneeProvider: TimelineProvider {
    func placeholder(in context: Context) -> MoneeEntry { MoneeEntry(date: Date(), s: [:]) }
    func getSnapshot(in context: Context, completion: @escaping (MoneeEntry) -> Void) { completion(MoneeEntry(date: Date(), s: MoneeShared.summary())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<MoneeEntry>) -> Void) {
        // アプリが要約を保存するたびに描き直される。日付が変わったときのために、次の0時にも描き直す。
        let next = Calendar.current.startOfDay(for: Date().addingTimeInterval(86400))
        completion(Timeline(entries: [MoneeEntry(date: Date(), s: MoneeShared.summary())], policy: .after(next)))
    }
}

// MARK: - 色（アプリの monee. の色に合わせる）

extension Color {
    static let mPrimary = Color(light: 0x426D59, dark: 0x7DB89A)
    static let mText = Color(light: 0x263D35, dark: 0xE3ECE6)
    static let mSub = Color(light: 0x5A6D62, dark: 0xA3B4AA)
    static let mSoft = Color(light: 0xE5F0E8, dark: 0x1F3229)
    static let mDanger = Color(light: 0xB35D58, dark: 0xE8968F)
    init(light: UInt32, dark: UInt32) {
        self = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light) })
    }
}
extension UIColor {
    convenience init(hex: UInt32) { self.init(red: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1) }
}

// MARK: - ボタンの動き（iOS 17 以降：ウィジェットから直接押せる）

struct RecordFavIntent: AppIntent {
    static var title: LocalizedStringResource = "いつものを記録"
    @Parameter(title: "番号") var index: Int
    init() {}
    init(index: Int) { self.index = index }
    func perform() async throws -> some IntentResult { MoneeShared.recordFav(index); return .result() }
}

struct ZeroDayIntent: AppIntent {
    static var title: LocalizedStringResource = "今日は0円でした"
    func perform() async throws -> some IntentResult { MoneeShared.recordZero(); return .result() }
}

// MARK: - ウィジェット①：残り予算（ホーム画面の小、ロック画面にも置ける）

struct BudgetView: View {
    @Environment(\.widgetFamily) var family
    let e: MoneeEntry
    var label: String { e.left == nil ? (e.hasData ? "今月の支出" : "monee.") : ((e.left ?? 0) < 0 ? "予算オーバー" : "今月の残り") }
    var amount: String { guard e.hasData else { return "開いてね" }; if let l = e.left { return MoneeShared.yen(abs(l)) }; return MoneeShared.yen(e.spent) }
    var body: some View {
        switch family {
        case .accessoryInline:
            Text("\(label) \(amount)")
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                Text(label).font(.caption2)
                Text(amount).font(.title3).fontWeight(.semibold).widgetAccentable()
                Text("今日 \(MoneeShared.yen(e.todaySpent))・\(e.todayCount)件").font(.caption2)
            }
        default:
            VStack(alignment: .leading, spacing: 6) {
                Text(label).font(.caption2).tracking(1).foregroundStyle(Color.mSub)
                Text(amount).font(.system(size: 30, weight: .light)).minimumScaleFactor(0.6).lineLimit(1)
                    .foregroundStyle((e.left ?? 0) < 0 ? Color.mDanger : Color.mText)
                if let l = e.left, e.budget > 0 {
                    ProgressView(value: Double(min(e.budget, max(0, e.budget - l))), total: Double(e.budget)).tint(Color(red: 0.56, green: 0.80, blue: 0.78))
                }
                Text("今日 \(MoneeShared.yen(e.todaySpent))・\(e.todayCount)件\(e.todayState == "zero" ? "（0円の日）" : "")").font(.caption2).foregroundStyle(Color.mSub).lineLimit(1)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
    }
}

struct BudgetWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MoneeBudget", provider: MoneeProvider()) { e in
            BudgetView(e: e).containerBackground(for: .widget) { Color(UIColor.systemBackground) }
        }
        .configurationDisplayName("monee. 残り予算")
        .description("今月の残り予算")
        .supportedFamilies([.systemSmall, .accessoryRectangular, .accessoryInline])
    }
}

// MARK: - ウィジェット②：お知らせ＋いつもの＋0円でした（ホーム画面の中）

struct QuickView: View {
    let e: MoneeEntry
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(e.noteText).font(.footnote).foregroundStyle(Color.mText).lineLimit(2)
            HStack(spacing: 6) {
                ForEach(Array(e.favs.enumerated()), id: \.offset) { i, f in
                    Button(intent: RecordFavIntent(index: i)) {
                        VStack(spacing: 2) {
                            Text(f["label"] as? String ?? "").font(.caption).fontWeight(.semibold).lineLimit(1)
                            Text(MoneeShared.yen((f["amount"] as? NSNumber)?.intValue ?? 0)).font(.caption2)
                        }.frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .buttonStyle(.plain).foregroundStyle(Color.mPrimary).background(Color.mSoft, in: RoundedRectangle(cornerRadius: 12))
                }
                if e.todayCount == 0 && e.todayState == "none" && e.hasData {
                    Button(intent: ZeroDayIntent()) {
                        Text("0円\nでした").font(.caption).fontWeight(.semibold).multilineTextAlignment(.center).frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .buttonStyle(.plain).foregroundStyle(Color.mPrimary).background(Color.mSoft, in: RoundedRectangle(cornerRadius: 12))
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

struct QuickWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MoneeQuick", provider: MoneeProvider()) { e in
            QuickView(e: e).containerBackground(for: .widget) { Color(UIColor.systemBackground) }
        }
        .configurationDisplayName("monee. すばやく記録")
        .description("いつもの・0円でしたをワンタップで")
        .supportedFamilies([.systemMedium])
    }
}
