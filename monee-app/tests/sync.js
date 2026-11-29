#!/usr/bin/env node
// アプリ版（Firebase）のテスト。先に「npm run emulators」でエミュレーターを起動し、「npm run build -- --emulator」で組み立てておく。
// 確かめること：登録・ログイン、記録が別の端末に届く、他人の記録は読めない、オフラインでも保存が固まらない、ログアウト。
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const WWW = path.join(__dirname, '..', 'www');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, r) => {
  const f = path.join(WWW, decodeURIComponent(q.url.split('?')[0].split('#')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(WWW) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await sleep(150); } return false; };
function expect(c, m) { if (!c) throw new Error(m); }

(async () => {
  await new Promise((r) => server.listen(5179, '127.0.0.1', r));
  const URL = 'http://127.0.0.1:5179/index.html';
  // 毎回まっさらにする
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-monee/databases/(default)/documents', { method: 'DELETE' });
  await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-monee/accounts', { method: 'DELETE' });

  const b = await chromium.launch();
  const results = [];
  const step = async (name, fn) => { try { await fn(); results.push('✓ ' + name); } catch (e) { results.push('✗ ' + name + ' — ' + e.message.split('\n')[0]); } };
  const device = async () => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const pg = await ctx.newPage(); pg.errors = []; pg.on('pageerror', (e) => pg.errors.push(e.message)); await pg.goto(URL); return { ctx, pg }; };
  const login = async (pg, email, pass, register) => {
    await pg.waitForSelector('#loginform');
    if (register) { await pg.click('#lg-switch'); await sleep(100); }
    await pg.fill('#lg-email', email); await pg.fill('#lg-pass', pass); await pg.click('#loginform button[type=submit]');
    expect(await until(() => pg.$('.homegrid, .dothero .bubble').then(Boolean).then(async (x) => x && !(await pg.$('#loginform')))), 'ログイン後にホームが出ない');
  };
  const quickSave = async (pg, amount, merchant) => {
    await pg.click('#view [data-act="quick"]'); await sleep(150);
    await pg.fill('#q-amount', String(amount)); await pg.fill('#q-merchant', merchant); await sleep(50);
    if (!(await pg.evaluate(() => S.q.category))) await pg.click('#q-cats .chip >> nth=0');
    await pg.click('#q-save');
  };
  const hasTxn = (pg, merchant) => pg.evaluate((m) => S.txns.some((t) => t.merchant === m), merchant);

  const A = await device(), A2 = await device(), B = await device();
  await step('はじめて使う：登録するとホームが出る', async () => { await login(A.pg, 'a@example.com', 'secret123', true); });
  await step('記録すると、別の端末（同じアカウント）に届く', async () => {
    await quickSave(A.pg, 680, 'スターバックス');
    expect(await until(() => hasTxn(A.pg, 'スターバックス')), '自分の端末に出ない');
    await login(A2.pg, 'a@example.com', 'secret123', false);
    expect(await until(() => hasTxn(A2.pg, 'スターバックス')), '別の端末に届かない');
  });
  await step('設定（予算）も同期される', async () => {
    await A.pg.evaluate(() => saveSettings({ budget: 50000 }));
    expect(await until(() => A2.pg.evaluate(() => settings().budget === 50000)), '予算が届かない');
  });
  await step('ほかの人のアカウントからは読めない', async () => {
    await login(B.pg, 'b@example.com', 'secret456', true);
    expect(!(await hasTxn(B.pg, 'スターバックス')), 'Bに Aの記録が見えている');
    const uidA = await A.pg.evaluate(() => firebase.auth().currentUser.uid);
    const r = await B.pg.evaluate(async (u) => { try { await firebase.firestore().collection(`users/${u}/txns`).get({ source: 'server' }); return 'read'; } catch (e) { return e.code; } }, uidA);
    expect(r === 'permission-denied', `Aの場所を読めてしまう（${r}）`);
  });
  await step('オフラインでも保存が固まらず、つながったら届く', async () => {
    await A.ctx.setOffline(true); await A.pg.evaluate(() => window.dispatchEvent(new Event('offline')));
    expect((await A.pg.textContent('#offline')).includes('同期します'), 'オフラインの案内がアプリ用でない');
    const t = Date.now(); await quickSave(A.pg, 320, 'セブンイレブン');
    expect(await until(() => A.pg.$('#q-save').then((x) => !x), 4000), 'オフラインで保存ボタンが固まった');
    expect(Date.now() - t < 5000, '保存に時間がかかりすぎ');
    expect(await hasTxn(A.pg, 'セブンイレブン'), 'オフラインの記録が画面に出ない');
    await A.ctx.setOffline(false); await A.pg.evaluate(() => window.dispatchEvent(new Event('online')));
    expect(await until(() => hasTxn(A2.pg, 'セブンイレブン'), 15000), 'つながったあと別の端末に届かない');
  });
  await step('ログアウトするとログイン画面に戻る', async () => {
    await A2.pg.evaluate(() => { location.hash = '#settings'; }); await sleep(200);
    await A2.pg.click('#lg-logout'); await sleep(100); await A2.pg.click('#cfy');
    expect(await until(() => A2.pg.$('#loginform').then(Boolean)), 'ログイン画面に戻らない');
  });
  await step('パスワードが違うと、わかる言葉でエラーが出る', async () => {
    await A2.pg.fill('#lg-email', 'a@example.com'); await A2.pg.fill('#lg-pass', 'wrongpass'); await A2.pg.click('#loginform button[type=submit]');
    expect(await until(() => A2.pg.textContent('#view').then((t) => t.includes('パスワードが違います'))), 'エラーが出ない');
  });
  await step('ページ版のバックアップ（JSON）をアプリで戻せる', async () => {
    const backup = JSON.stringify({ app: 'monee.', version: 2, exportedAt: new Date().toISOString(), settings: { budget: 60000, name: 'テスト' },
      transactions: [
        { id: 'old1', type: 'expense', status: 'confirmed', amount: 7360, date: '2026-11-01', merchant: '買い物', category: 'other', method: 'クレジットカード', items: [], updatedAt: '2026-11-07T07:15:00.000Z' },
        { id: 'old2', type: 'expense', status: 'confirmed', amount: 456, date: '2026-11-01', merchant: 'スターバックス', category: 'cafe', method: '', items: [], tax: 33, updatedAt: '2026-11-07T07:08:00.000Z' },
      ], gaman: [{ id: 'g1', name: 'お菓子', amount: 300, date: '2026-11-20', status: 'pending' }], days: { '2026-11-10': { zero: true } } });
    await B.pg.evaluate(() => { location.hash = '#settings'; }); await sleep(200);
    await B.pg.click('[data-act="restore"]'); await sleep(100);
    await B.pg.evaluate((t) => previewRestore(new File([t], 'monee.json')), backup); await sleep(200);
    await B.pg.check('#rs-settings'); await B.pg.click('[data-act="rsok"]');
    expect(await until(() => B.pg.evaluate(() => S.txns.filter((t) => t.id === 'old1' || t.id === 'old2').length === 2)), '記録が戻らない');
    expect(await until(() => B.pg.evaluate(() => S.skips.length === 1 && dayState('2026-11-10') === 'zero' && settings().budget === 60000)), 'がまん・0円の日・設定が戻らない');
  });
  for (const d of [A, A2, B]) if (d.pg.errors.length) results.push('✗ JSエラー: ' + [...new Set(d.pg.errors)].join(' / '));
  await b.close(); server.close();
  console.log(results.join('\n'));
  const fail = results.filter((r) => r.startsWith('✗')).length;
  console.log(`\n${results.length - fail}/${results.length} 成功`);
  process.exit(fail ? 1 : 0);
})();
