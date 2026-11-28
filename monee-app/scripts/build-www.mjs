// アプリに入れる画面（www/）を組み立てる。画面のコードは ../monee を使い、アプリ用のファイルを足すだけ。
// 使い方: npm run build            （本番の設定 src/config.js）
//         npm run build -- --emulator （テスト用：手元の Firebase エミュレーターにつなぐ）
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const web = join(root, '..', 'monee');
const www = join(root, 'www');
const emulator = process.argv.includes('--emulator');

rmSync(www, { recursive: true, force: true });
mkdirSync(join(www, 'vendor'), { recursive: true });
mkdirSync(join(www, 'app'), { recursive: true });
for (const d of ['css', 'js']) cpSync(join(web, d), join(www, d), { recursive: true });
for (const f of ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js']) cpSync(join(root, 'node_modules', 'firebase', f), join(www, 'vendor', f));
for (const f of ['store-firebase.js', 'widget-bridge.js']) { try { cpSync(join(root, 'src', f), join(www, 'app', f)); } catch { /* まだない段階 */ } }
let config = readFileSync(join(root, 'src', 'config.js'), 'utf8');
if (emulator) config += "\nwindow.MONEE_FIREBASE.emulator='127.0.0.1';if(!window.MONEE_FIREBASE.app.apiKey)window.MONEE_FIREBASE.app={apiKey:'demo-key',authDomain:'demo-monee.firebaseapp.com',projectId:'demo-monee'};\n";
writeFileSync(join(www, 'app', 'config.js'), config);

let html = readFileSync(join(web, 'index.html'), 'utf8');
const appScripts = ['vendor/firebase-app-compat.js', 'vendor/firebase-auth-compat.js', 'vendor/firebase-firestore-compat.js', 'app/config.js', 'app/widget-bridge.js', 'app/store-firebase.js']
  .filter((s) => { try { readFileSync(join(www, s)); return true; } catch { return false; } })
  .map((s) => `<script src="${s}"></script>`).join('\n');
if (!html.includes('<script src="js/core.js"></script>')) throw new Error('monee/index.html の形が変わった：core.js の読み込みが見つからない');
html = html.replace('<script src="js/core.js"></script>', appScripts + '\n<script src="js/core.js"></script>');
// アプリでは、画面の上下に端末の切り欠きがあるのでそのまま。ほかは共通。
writeFileSync(join(www, 'index.html'), html);
console.log(`www/ を組み立てました${emulator ? '（エミュレーター用）' : ''}`);
