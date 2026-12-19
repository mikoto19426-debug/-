#!/usr/bin/env node
// ウェブサイト版（docs/）のテスト。先に「npm run emulators」と「npm run build:web-emulator」。
// 確かめること：登録して記録できる／オフライン用の仕組みが入る／オフラインで開き直しても画面が出る／
// プライバシーポリシーが開ける／アカウント削除で記録とアカウントが消える／Web で使えない機能を出さない
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const DOCS = path.join(__dirname, '..', '..', 'docs');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((q, r) => {
  // GitHub Pages と同じく /-/ の下に置く
  let u = decodeURIComponent(q.url.split('?')[0]); if (!u.startsWith('/-/')) { r.writeHead(404); return r.end(); }
  const f = path.join(DOCS, u.slice(3).replace(/^$|\/$/, (m) => m + 'index.html'));
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await sleep(150); } return false; };
function expect(c, m) { if (!c) throw new Error(m); }

(async () => {
  await new Promise((r) => server.listen(5190, '127.0.0.1', r));
  const URL = 'http://127.0.0.1:5190/-/';
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-monee/databases/(default)/documents', { method: 'DELETE' });
  await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-monee/accounts', { method: 'DELETE' });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const pg = await ctx.newPage();
  const errors = []; pg.on('pageerror', (e) => errors.push(e.message));
  const results = [];
  const step = async (name, fn) => { try { await fn(); results.push('✓ ' + name); } catch (e) { results.push('✗ ' + name + ' — ' + e.message.split('\n')[0]); } };

  await step('開くとログイン画面。ホーム画面に追加の情報（manifest・アイコン）がある', async () => {
    await pg.goto(URL); await pg.waitForSelector('#loginform');
    const m = await pg.evaluate(async () => { const l = document.querySelector('link[rel=manifest]'); const j = await (await fetch(l.href)).json(); return { name: j.name, icons: j.icons.length, web: window.MONEE_WEB }; });
    expect(m.name === 'monee.' && m.icons >= 2 && m.web === true, 'manifest かアイコンがない');
  });
  await step('登録して記録できる', async () => {
    await pg.click('#lg-switch'); await pg.fill('#lg-email', 'web@example.com'); await pg.fill('#lg-pass', 'secret123'); await pg.click('#loginform button[type=submit]');
    expect(await until(() => pg.$('.bento').then(Boolean)), 'ホームが出ない');
    await pg.click('[data-act="quick"] >> visible=true'); await sleep(150);
    await pg.fill('#q-amount', '680'); await pg.fill('#q-merchant', 'スターバックス'); await sleep(50);
    if (!(await pg.evaluate(() => S.q.category))) await pg.click('#q-cats .chip >> nth=0');
    await pg.click('#q-save');
    expect(await until(() => pg.evaluate(() => S.txns.some((t) => t.merchant === 'スターバックス'))), '記録が出ない');
  });
  await step('Web で使えない機能（レシート・話して記録）は出さない', async () => {
    await pg.click('[data-act="quick"] >> visible=true'); await sleep(150);
    expect(!(await pg.$('#layer a[href="#add-scan"]')) && !(await pg.$('#layer a[href="#add-chat"]')), 'レシートか話して記録の入口が出ている');
    await pg.keyboard.press('Escape');
  });
  await step('オフライン用の仕組みが入り、オフラインで開き直しても画面が出る', async () => {
    expect(await until(() => pg.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.active)), 'service worker が動いていない');
    await pg.reload(); await sleep(800); // 一度、仕組みの下で開く
    await ctx.setOffline(true);
    await pg.reload(); await sleep(1500);
    const ok = await pg.evaluate(() => !!document.querySelector('.bento, #loginform, .skel, .sk'));
    await ctx.setOffline(false);
    expect(ok, 'オフラインで開き直すと画面が出ない');
    await until(() => pg.$('.bento').then(Boolean));
  });
  await step('プライバシーポリシーが設定から開ける', async () => {
    await pg.evaluate(() => { location.hash = '#settings'; }); await sleep(300);
    const href = await pg.getAttribute('a[href="privacy.html"]', 'href');
    expect(href, '設定にプライバシーポリシーがない');
    const res = await pg.evaluate(async () => (await fetch('privacy.html')).ok);
    expect(res, 'privacy.html が開けない');
  });
  await step('アカウント削除で、記録とアカウントが消える', async () => {
    const uid = await pg.evaluate(() => firebase.auth().currentUser.uid);
    await pg.click('#lg-delete'); await sleep(100);
    await pg.fill('#cfw', '削除'); await pg.click('#cfy');
    expect(await until(() => pg.$('#loginform').then(Boolean), 15000), '削除のあとログイン画面に戻らない');
    const docs = await (await fetch(`http://127.0.0.1:8080/v1/projects/demo-monee/databases/(default)/documents/users/${uid}/txns`, { headers: { Authorization: 'Bearer owner' } })).json();
    expect(!docs.documents || docs.documents.length === 0, '記録が残っている');
    const acc = await (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-monee/accounts:query', { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: '{}' })).json();
    expect(!(acc.userInfo || []).some((u) => u.localId === uid), 'アカウントが残っている');
  });
  if (errors.length) results.push('✗ JSエラー: ' + [...new Set(errors)].join(' / '));
  await b.close(); server.close();
  console.log(results.join('\n'));
  const fail = results.filter((r) => r.startsWith('✗')).length;
  console.log(`\n${results.length - fail}/${results.length} 成功`);
  process.exit(fail ? 1 : 0);
})();
