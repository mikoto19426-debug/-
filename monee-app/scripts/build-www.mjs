// アプリに入れる画面（www/）を組み立てる。画面のコードは ../monee を使い、アプリ用のファイルを足すだけ。
// 使い方: npm run build            （本番の設定 src/config.js）
//         npm run build -- --emulator （テスト用：手元の Firebase エミュレーターにつなぐ）
//         npm run build:web          （ウェブサイト版を ../docs に書き出す。GitHub Pages で公開する場所）
//   ウェブサイト版：ウィジェットの橋渡しは入れず、ホーム画面に追加・オフライン用の部品（src/web/）を足す
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const web = join(root, '..', 'monee');
const emulator = process.argv.includes('--emulator');
const isWeb = process.argv.includes('--web');
const www = isWeb ? join(root, '..', 'docs') : join(root, 'www');

rmSync(www, { recursive: true, force: true });
mkdirSync(join(www, 'vendor'), { recursive: true });
mkdirSync(join(www, 'app'), { recursive: true });
for (const d of ['css', 'js']) cpSync(join(web, d), join(www, d), { recursive: true });
for (const f of ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js']) cpSync(join(root, 'node_modules', 'firebase', f), join(www, 'vendor', f));
for (const f of isWeb ? ['store-firebase.js'] : ['store-firebase.js', 'widget-bridge.js']) { try { cpSync(join(root, 'src', f), join(www, 'app', f)); } catch { /* まだない段階 */ } }
let config = readFileSync(join(root, 'src', 'config.js'), 'utf8');
if (emulator) config += "\nwindow.MONEE_FIREBASE.emulator='127.0.0.1';if(!window.MONEE_FIREBASE.app.apiKey)window.MONEE_FIREBASE.app={apiKey:'demo-key',authDomain:'demo-monee.firebaseapp.com',projectId:'demo-monee'};\n";
writeFileSync(join(www, 'app', 'config.js'), config);

let html = readFileSync(join(web, 'index.html'), 'utf8');
const appScripts = ['vendor/firebase-app-compat.js', 'vendor/firebase-auth-compat.js', 'vendor/firebase-firestore-compat.js', 'app/config.js', 'app/widget-bridge.js', 'app/store-firebase.js']
  .filter((s) => { try { readFileSync(join(www, s)); return true; } catch { return false; } })
  .map((s) => `<script src="${s}"></script>`).join('\n');
if (!html.includes('<script src="js/core.js"></script>')) throw new Error('monee/index.html の形が変わった：core.js の読み込みが見つからない');
html = html.replace('<script src="js/core.js"></script>', appScripts + '\n<script src="js/core.js"></script>');
if (isWeb) {
  // ホーム画面に追加・オフラインで開く（PWA）。キャッシュの名前は組み立てた時刻で変え、新しい版が届くようにする
  const version = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
  for (const f of ['manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'privacy.html', 'register-sw.js']) cpSync(join(root, 'src', 'web', f), join(www, f));
  const files = ['./', 'index.html', 'privacy.html', 'manifest.webmanifest', 'icon.svg', 'app/config.js', 'app/store-firebase.js', 'vendor/firebase-app-compat.js', 'vendor/firebase-auth-compat.js', 'vendor/firebase-firestore-compat.js', 'register-sw.js', 'css/style.css'];
  for (const f of readdirSync(join(www, 'js'))) files.push('js/' + f);
  writeFileSync(join(www, 'sw.js'), readFileSync(join(root, 'src', 'web', 'sw.js'), 'utf8').replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files)));
  writeFileSync(join(www, '.nojekyll'), ''); // GitHub Pages に「そのまま出して」と伝える
  html = html.replace('<link rel="stylesheet" href="css/style.css">', '<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icon.svg" type="image/svg+xml">\n<link rel="apple-touch-icon" href="icon-192.png">\n<meta name="theme-color" content="#ECEEED">\n<meta name="description" content="お金の記録と、ふりかえり。">\n<link rel="stylesheet" href="css/style.css">');
  html = html.replace('</body>', '<script src="register-sw.js"></script>\n</body>');
  html = html.replace('<script src="vendor/firebase-app-compat.js"></script>', '<script>window.MONEE_WEB=true</script>\n<script src="vendor/firebase-app-compat.js"></script>');
}
writeFileSync(join(www, 'index.html'), html);
console.log(`${isWeb ? 'docs/（ウェブサイト版）' : 'www/'} を組み立てました${emulator ? '（エミュレーター用）' : ''}`);
