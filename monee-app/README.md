# monee. アプリ（iPhone・Android）

`../monee` の画面をそのまま使い、スマホのアプリにしたもの（Capacitor）。
記録は Firebase（Google のクラウド）に保存し、同じアカウントでログインした端末どうしで同期します。
ホーム画面とロック画面にウィジェットを置けます。

## しくみ

| 場所 | 中身 |
|---|---|
| `../monee/` | 画面のコード（claude.ai のページと共有。アプリ用に別のコピーは作らない） |
| `src/store-firebase.js` | アプリの保存先（Firebase）とログイン画面。`window.MONEE_STORE` として画面に渡す |
| `src/widget-bridge.js` | ウィジェットとの橋渡し（要約を渡す／ウィジェットで押した記録を保存する） |
| `src/config.js` | Firebase の設定（下の手順1で入れる） |
| `firestore.rules` | アクセスルール：本人しか自分の記録を読み書きできない |
| `scripts/build-www.mjs` | `www/`（アプリに入る画面）を組み立てる |
| `android/` | Android のアプリ。ウィジェットは `app/src/main/java/jp/monee/app/widget/` |
| `ios/App/` | iPhone のアプリ。`App/MoneeShared.swift`・`MoneeWidgetPlugin.swift`・`MoneeViewController.swift` |
| `ios/MoneeWidget/` | iPhone のウィジェット（手順3で Xcode のターゲットに入れる） |
| `tests/sync.js` / `tests/widget.js` | エミュレーターを使ったテスト |

ウィジェットで押した記録（いつもの・0円でした）は、まず端末の中の「順番待ち」に入り、**アプリを開いたときに**クラウドへ保存されます。
それぞれの記録には番号が付いているので、二重に保存されることはありません。

---

## 手順1：Firebase を用意する（最初に1回）

1. https://console.firebase.google.com/ を開き、「プロジェクトを作成」。名前は `monee` など。Google アナリティクスはオフでよい。
2. 左のメニュー「構築」→ **Authentication** →「始める」→「ログイン方法」で **メール / パスワード** を有効にする。
3. 左のメニュー「構築」→ **Firestore Database** →「データベースを作成」。場所は **asia-northeast1（東京）**、「本番環境モード」で作成。
4. Firestore の「ルール」タブを開き、このフォルダの `firestore.rules` の中身をそのまま貼って「公開」。
5. 「プロジェクトの設定」（歯車）→「マイアプリ」→ ウェブ（`</>`）のアイコンでアプリを追加（名前は `monee-app`）。
   表示された `firebaseConfig` の値（apiKey・authDomain・projectId・storageBucket・messagingSenderId・appId）を `src/config.js` に貼る。
   この値はアプリに入れて配る前提のもので、秘密ではありません（守りは手順4のルール）。

## 手順2：Android に入れる

パソコンに [Android Studio](https://developer.android.com/studio) を入れておく。

```sh
cd monee-app
npm install
npm run build          # www/ を組み立てる
npx cap sync android   # 画面を Android のアプリにコピー
npx cap open android   # Android Studio で開く
```

スマホを USB でつなぎ（スマホ側で「開発者向けオプション」→「USB デバッグ」をオン）、Android Studio の ▶ を押すとインストールされます。
ウィジェットは、ホーム画面を長押し →「ウィジェット」→「monee.」から置けます。

## 手順3：iPhone に入れる（Mac が必要）

Mac に Xcode（App Store から無料）を入れておく。

```sh
cd monee-app
npm install
npm run build
npx cap sync ios
npx cap open ios       # Xcode で開く
```

Xcode で次の操作をします（最初に1回）。

1. **自分のアカウントで署名する**：左の一覧で「App」→ TARGETS の「App」→「Signing & Capabilities」→ Team に自分の Apple ID を選ぶ。
   Bundle Identifier が使えないと言われたら、`jp.monee.app` を `jp.あなたの名前.monee` などに変える。
2. **ウィジェットのターゲットを作る**：メニュー File → New → Target… →「Widget Extension」→ 名前を `MoneeWidget` にして作成
   （「Include Configuration App Intent」「Live Activity」のチェックは外す。「Activate」と聞かれたら Activate）。
3. Xcode が作った `MoneeWidget` フォルダの中の `.swift` ファイルを**すべて削除**し、
   このリポジトリの `ios/MoneeWidget/MoneeWidgetBundle.swift` と `MoneeWidgets.swift` を Xcode の `MoneeWidget` フォルダにドラッグする（Target は MoneeWidgetExtension にチェック）。
4. 左の一覧で `App/MoneeShared.swift` を選び、右の「Target Membership」で **MoneeWidgetExtension にもチェック**を入れる。
5. **App Group を付ける**（アプリとウィジェットでデータを共有するため）：
   TARGETS の「App」→「Signing & Capabilities」→「+ Capability」→「App Groups」→「+」で `group.jp.monee.app` を追加。
   TARGETS の「MoneeWidgetExtension」にも同じ App Group を追加する。
   （名前を変えた場合は、`App/MoneeShared.swift` の `group` も同じ名前にする）
6. TARGETS の「MoneeWidgetExtension」→「General」→ Minimum Deployments を **iOS 17.0** にする（ウィジェットのボタンに必要）。
7. iPhone を Mac につなぎ、上のバーで自分の iPhone を選んで ▶。
   初回は iPhone の「設定」→「一般」→「VPN とデバイス管理」で自分の開発者を「信頼」する。

Apple の開発者登録（有料）をしていない場合、iPhone に入れたアプリは 7 日で開けなくなります。そのときは同じ手順でもう一度 ▶ を押してください。

ウィジェットは、ホーム画面を長押し → 左上の「＋」→「monee.」から置けます。ロック画面にも「残り予算」を置けます。

## 手順4：今までの記録を引っ越す

1. claude.ai の monee.（ページ版）を開き、「設定」→「データを書き出す」→「JSON（バックアップ用）」で保存する。
2. そのファイルをスマホに送る（AirDrop・メール・Google ドライブなど）。
3. アプリで登録・ログインし、「設定」→「バックアップから戻す」→ ファイルを選ぶ →「合体して戻す」。

## 開発するとき

```sh
npm run emulators                  # 別の画面で起動したままにする（Firebase のエミュレーター）
npm run build -- --emulator        # エミュレーターにつなぐ設定で組み立てる
node tests/sync.js                 # 登録・同期・他人の記録は読めない・オフライン・ログアウト
node tests/widget.js               # ウィジェットとの橋渡し
```

画面のコードを変えたら、`../monee` で `node tests/smoke.js` も通すこと（claude.ai のページ版と共有しているため）。

## まだできないこと

- ドットとの会話・レシート読み取り（Claude の API とサーバーが必要）
- ウィジェットから直接クラウドに保存すること（今はアプリを開いたときに保存）
- アプリ版の「データを書き出す」は、ファイル保存ではなくコピー（クリップボード）
- 文字の書体はインターネットから読み込むため、オフラインでは近い書体になる
