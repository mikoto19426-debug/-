#!/usr/bin/env node
// ウィジェットとの橋渡し（src/widget-bridge.js）のテスト。ネイティブ側の代わりに偽のプラグインを入れて確かめる。
// 先に「npm run emulators」と「npm run build -- --emulator」。
// 確かめること：要約の中身、ウィジェットで押した記録が保存される、同じ記録が二重にならない、保存できた分だけ順番待ちから消える。
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const WWW = path.join(__dirname, '..', 'www');
const server = http.createServer((q, r) => {
  const f = path.join(WWW, decodeURIComponent(q.url.split('?')[0].split('#')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(WWW) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(f).pipe(r);
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await sleep(150); } return false; };
function expect(c, m) { if (!c) throw new Error(m); }

// 偽のネイティブプラグイン（Android の MoneeWidgetPlugin / iPhone の MoneeWidgetPlugin と同じ呼び方）
const FAKE = `(() => {
  const today = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); })();
  window.__w = { summary: null, acked: [], queue: [
    { id: 'wfav1', type: 'fav', amount: 680, merchant: 'スターバックス', category: 'cafe', method: 'QR決済', date: today },
    { id: 'wzero1', type: 'zero', date: '2026-01-05' },
  ] };
  window.Capacitor = { Plugins: { MoneeWidget: {
    save: async ({ json }) => { window.__w.summary = JSON.parse(json); },
    getQueue: async () => ({ items: JSON.parse(JSON.stringify(window.__w.queue)) }),
    ack: async ({ ids }) => { window.__w.acked.push(...ids); window.__w.queue = window.__w.queue.filter((x) => !ids.includes(x.id)); },
  } } };
})();`;

(async () => {
  await new Promise((r) => server.listen(5181, '127.0.0.1', r));
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-monee/databases/(default)/documents', { method: 'DELETE' });
  await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-monee/accounts', { method: 'DELETE' });
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errors = []; pg.on('pageerror', (e) => errors.push(e.message));
  await pg.addInitScript(FAKE);
  await pg.goto('http://127.0.0.1:5181/index.html');
  const results = [];
  const step = async (name, fn) => { try { await fn(); results.push('✓ ' + name); } catch (e) { results.push('✗ ' + name + ' — ' + e.message.split('\n')[0]); } };

  await step('ログインすると、ウィジェットで押した記録が保存される', async () => {
    await pg.waitForSelector('#loginform'); await pg.click('#lg-switch');
    await pg.fill('#lg-email', 'w@example.com'); await pg.fill('#lg-pass', 'secret123'); await pg.click('#loginform button[type=submit]');
    expect(await until(() => pg.evaluate(() => S.txns.some((t) => t.id === 'wfav1' && t.source === 'widget'))), 'いつものが保存されない');
    expect(await until(() => pg.evaluate(() => dayState('2026-01-05') === 'zero')), '0円の日が保存されない');
    expect(await until(() => pg.evaluate(() => window.__w.queue.length === 0)), '順番待ちが空にならない');
  });
  await step('同じ記録をもう一度渡しても二重にならない', async () => {
    await pg.evaluate(() => { window.__w.queue.push({ id: 'wfav1', type: 'fav', amount: 680, merchant: 'スターバックス', category: 'cafe', method: 'QR決済', date: today() }); });
    await pg.evaluate(() => MONEE_WIDGET.drain()); await sleep(500);
    expect(await pg.evaluate(() => S.txns.filter((t) => t.merchant === 'スターバックス').length) === 1, '二重に保存された');
  });
  await step('要約に残り予算・今日の数字・ドット・いつものが入る', async () => {
    await pg.evaluate(async () => { await saveSettings({ budget: 30000 }); await saveTxn('x2', buildTxn({ type: 'expense', amount: 680, date: ymd(new Date(Date.now() - 864e5)), merchant: 'スターバックス', category: 'cafe', method: 'QR決済' }, 'quick')); });
    expect(await until(() => pg.evaluate(() => window.__w.summary && window.__w.summary.budget === 30000 && window.__w.summary.favs.length > 0)), '要約が届かない');
    const s = await pg.evaluate(() => window.__w.summary);
    expect(s.left === 30000 - 1360, `残り予算が違う（${s.left}）`);
    expect(s.today.spent === 680 && s.today.count === 1 && s.today.state === 'spent', '今日の数字が違う');
    expect(['happy', 'calm', 'worried'].includes(s.dot.mood) && s.dot.text, 'ドットがない');
    expect(s.favs[0].merchant === 'スターバックス' && s.favs[0].amount === 680, 'いつものが違う');
  });
  await step('保存できなかった記録は順番待ちに残る', async () => {
    await pg.evaluate(() => { window.__w.queue.push({ id: 'bad/id', type: 'fav', amount: 100, merchant: 'x', category: 'food', method: '', date: today() }); });
    await pg.evaluate(() => MONEE_WIDGET.drain()); await sleep(800);
    expect(await pg.evaluate(() => window.__w.queue.some((x) => x.id === 'bad/id')), '保存できなかったのに消えた');
  });
  if (errors.length) results.push('✗ JSエラー: ' + [...new Set(errors)].join(' / '));
  await b.close(); server.close();
  console.log(results.join('\n'));
  const fail = results.filter((r) => r.startsWith('✗')).length;
  console.log(`\n${results.length - fail}/${results.length} 成功`);
  process.exit(fail ? 1 : 0);
})();
