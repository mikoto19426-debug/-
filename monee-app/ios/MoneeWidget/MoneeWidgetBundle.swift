import WidgetKit
import SwiftUI

/// monee. のウィジェット一式。Xcode で作る「MoneeWidget」ターゲットに入れる（手順は monee-app/README.md）。
@main
struct MoneeWidgetBundle: WidgetBundle {
    var body: some Widget {
        BudgetWidget()
        QuickWidget()
    }
}
