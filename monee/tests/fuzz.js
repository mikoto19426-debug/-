#!/usr/bin/env node
// ランダム操作テスト：人が使うようにランダムな操作を N 回して、毎回「壊れていないか」を確かめる。
// 使い方: node tests/fuzz.js [回数=1000] [種=1]   同じ種なら同じ操作の順番になる（バグを再現できる）。
// 毎回確かめること（不変条件）：
//   JSエラーがない／横にはみ出さない／画面に NaN・undefined・[object Object] が出ない／
//   カテゴリ別の合計＝支出の合計／保存先と画面の件数が合う／ホームの板は決まったものだけ／
//   店名に入れたHTMLが動かない（XSS）
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const N = +process.argv[2] || 1000;
const SEED = +process.argv[3] || 1;
const PAGE = 'file://' + path.resolve(__dirname, '..', 'index.html');
const MOCK = fs.readFileSync(path.join(__dirname, 'mock.js'), 'utf8');

// 種から作る乱数（同じ種なら同じ並び）
let st = SEED >>> 0 || 1;
const rnd = () => { st ^= st << 13; st >>>= 0; st ^= st >> 17; st ^= st << 5; st >>>= 0; return st / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const AMOUNTS = ['680', '１２００', '0', '-500', 'abc', '99999999', '1,234', '３００円', '', '7'];
const NAMES = ['スターバックス', 'セブンイレブン', '<img src=x onerror="window.__xss=1">', '😀カフェ', 'あ'.repeat(80), '', 'ローソン', 'ドトール', '"引用"\'と\'', 'バイト代'];
const ROUTES = ['#home', '#history', '#add', '#add-manual', '#add-scan', '#add-chat', '#insights', '#settings'];

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('dialog', (d) => d.dismiss());
  await pg.addInitScript(MOCK);
  await pg.goto(PAGE);
  await sleep(500);

  const click = async (sel) => { const el = await pg.$(sel); if (!el) return false; try { await el.click({ timeout: 800 }); return true; } catch { return false; } };
  const clickAny = async (sel) => { const els = await pg.$$(sel); const vis = []; for (const e of els) if (await e.isVisible()) vis.push(e); if (!vis.length) return false; try { await pick(vis).click({ timeout: 800 }); return true; } catch { return false; } };
  const fill = async (sel, v) => { const el = await pg.$(sel); if (el && await el.isVisible()) { try { await el.fill(v, { timeout: 800 }); } catch {} } };
  const go = (h) => pg.evaluate((x) => { location.hash = x; }, h);
  const closeLayer = () => pg.keyboard.press('Escape');

  const ACTIONS = {
    async route() { await closeLayer(); await go(pick(ROUTES)); },
    async quickRecord() {
      await closeLayer();
      if (!(await clickAny('[data-act="quick"]'))) return;
      await fill('#q-amount', pick(AMOUNTS)); await fill('#q-merchant', pick(NAMES));
      if (rnd() < .3) await clickAny('[data-act="qtype"]');
      if (rnd() < .8) await clickAny('#q-cats .chip');
      if (rnd() < .3) await clickAny('[data-act="qdate"]');
      await click('#q-save'); if (rnd() < .5) await click('#q-save'); // 重複の確認を通すため2回押すこともある
    },
    async fav() { await closeLayer(); await go('#home'); await sleep(40); await clickAny('.fav[data-act="fav"]'); },
    async feel() { await clickAny('[data-act="feel"]'); },
    async detailAndAct() {
      await closeLayer(); await go('#history'); await sleep(40);
      if (!(await clickAny('.tx[data-act="detail"]'))) return;
      const act = pick(['feel', 'delete', 'cancel', 'edit', 'again', 'refund', 'close']);
      if (act === 'feel') await clickAny('#layer [data-act="feel"]');
      else if (act === 'delete' || act === 'cancel') { if (await click(`#layer [data-act="${act}"]`)) { await sleep(40); await click('#cfy'); if (rnd() < .4) { await sleep(40); await click('.toast:last-child button'); } } }
      else if (act === 'edit') { if (await click('#layer [data-act="edit"]')) { await sleep(60); await fill('#f-amount', pick(AMOUNTS)); await click('#fsave'); } }
      else if (act === 'again') { if (await click('#layer [data-act="again"]')) { await sleep(40); await click('#q-save'); } }
      else if (act === 'refund') { if (await click('#layer [data-act="refund"]')) { await sleep(40); await fill('#rfa', pick(AMOUNTS)); await click('#rfok'); } }
      else await closeLayer();
    },
    async manualForm() {
      await closeLayer(); await go('#add-manual'); await sleep(60);
      if (rnd() < .4) await clickAny('[data-act="ftype"]');
      await fill('#f-amount', pick(AMOUNTS)); await fill('#f-merchant', pick(NAMES));
      if (rnd() < .5) await clickAny('[data-act="fcat"]');
      if (rnd() < .3) { await click('[data-act="additem"]'); await fill('#it-0-name', pick(NAMES)); await fill('#it-0-total', pick(AMOUNTS)); }
      await click(rnd() < .2 ? '[data-act="savedraft"]' : '#fsave');
    },
    async insights() {
      await closeLayer(); await go('#insights'); await sleep(40);
      const a = pick(['unit', 'off', 'day', 'bar', 'fam']);
      if (a === 'unit') await clickAny('[data-act="iunit"]');
      else if (a === 'off') await clickAny('[data-act="ioff"]:not([disabled])');
      else if (a === 'day') { await clickAny('.cal button'); if (rnd() < .5) await clickAny('#view [data-act="zeroday"], #view [data-act="unzeroday"]'); }
      else if (a === 'bar') await clickAny('.chart .hit');
      else await clickAny('[data-act="ifam"]');
    },
    async history() {
      await closeLayer(); await go('#history'); await sleep(40);
      const a = pick(['q', 'period', 'filter', 'more']);
      if (a === 'q') await fill('#hq', pick(['', 'スタ', '<script>', 'zzz', 'カフェ']));
      else if (a === 'period') await clickAny('[data-act="hp"]');
      else if (a === 'filter') { await click('.hfilter summary'); const sel = pick(['#htype', '#hcat', '#hmethod']); const el = await pg.$(sel); if (el && await el.isVisible()) { const opts = await el.$$eval('option', (o) => o.map((x) => x.value)); await el.selectOption(pick(opts)).catch(() => {}); } }
      else await click('[data-act="hmore"]');
    },
    async gaman() {
      await closeLayer();
      await pg.evaluate(() => gamanSheet()); await sleep(40);
      await fill('#g-name', pick(NAMES)); await fill('#g-amt', pick(AMOUNTS));
      if (rnd() < .4) await click('#g-moved');
      await click('[data-act="gsave"]');
      if (rnd() < .3) { await closeLayer(); await pg.evaluate(() => gamanMoveSheet()); await sleep(40); await click('[data-act="gmoveok"]'); }
    },
    async settings() {
      await closeLayer();
      const a = pick(['budget', 'catbud', 'opt', 'week', 'exclude']);
      await pg.evaluate(async ([a, r1, r2]) => {
        if (a === 'budget') await saveSettings({ budget: r1 < .2 ? null : Math.floor(r2 * 120000), alertAt: [70, 80, 90][Math.floor(r1 * 3)] });
        else if (a === 'catbud') await saveSettings({ catBudgets: r1 < .3 ? {} : { cafe: Math.floor(r2 * 9000), food: Math.floor(r1 * 20000) } });
        else if (a === 'opt') {
          const m = { split: r1 < .5, card: r2 < .5, accounts: r1 > .3, income: r2 > .4 };
          const d = new Date(Date.now() + Math.floor(r2 * 20) * 864e5).getDate();
          await saveSettings({ modules: m, cards: [{ method: 'クレジットカード', close: Math.floor(r1 * 32), pay: Math.floor(r2 * 32), from: '銀行口座' }], accounts: { 現金: Math.floor(r1 * 50000), 銀行口座: Math.floor(r2 * 300000) }, accountsAsOf: ymd(new Date(Date.now() - Math.floor(r1 * 60) * 864e5)), paydays: [{ id: 'p', name: 'バイト代', day: r1 < .2 ? 0 : d, amount: 30000, method: '銀行口座' }] });
        }
        else if (a === 'week') await saveSettings({ weekStart: r1 < .5 ? 0 : 1 });
        else await saveSettings({ excludeWords: r1 < .5 ? [] : ['かぞくのおさいふ', 'テスト'] });
      }, [a, rnd(), rnd()]);
    },
    async lend() {
      await closeLayer();
      await pg.evaluate(() => saveSettings({ modules: { ...(settings().modules || {}), split: true } })); await sleep(40);
      await go('#history'); await sleep(40);
      if (!(await clickAny('.tx[data-act="detail"]'))) return;
      if (await click('#layer [data-oact="lendform"]')) { await fill('#ln-who', pick(NAMES)); await fill('#ln-amt', pick(AMOUNTS)); await click('#layer [data-oact="lendsave"]'); }
      else await clickAny('#layer [data-oact="settle"], #layer [data-oact="unlend"]');
    },
    async restore() {
      await closeLayer();
      const json = await pg.evaluate(() => exportData('json').data);
      await go('#settings'); await sleep(40);
      if (!(await click('[data-act="restore"]'))) return;
      const text = rnd() < .2 ? '{"broken":' : json;
      await pg.evaluate((t) => previewRestore(new File([t], 'b.json')), text); await sleep(80);
      await click('[data-act="rsok"]');
    },
    async net() { await pg.evaluate((on) => window.dispatchEvent(new Event(on ? 'online' : 'offline')), rnd() < .5); },
    async resize() { await ctx.pages()[0].setViewportSize(rnd() < .7 ? { width: 390, height: 844 } : { width: 1280, height: 800 }); },
    async footprint() { await closeLayer(); await go('#home'); await sleep(40); await click('[data-act="footprint"]'); },
  };
  const WEIGHTS = { route: 8, quickRecord: 14, fav: 6, feel: 5, detailAndAct: 12, manualForm: 8, insights: 10, history: 8, gaman: 5, settings: 7, lend: 4, restore: 2, net: 3, resize: 3, footprint: 2 };
  const bag = Object.entries(WEIGHTS).flatMap(([k, w]) => Array(w).fill(k));

  const problems = [];
  const counts = {};
  const t0 = Date.now();
  for (let i = 1; i <= N; i++) {
    const name = pick(bag); counts[name] = (counts[name] || 0) + 1;
    const before = errors.length;
    try { await ACTIONS[name](); } catch (e) { /* 操作そのものの失敗（要素がない等）は、画面が変わったためなので数えない */ }
    await sleep(int(20, 60));
    // ---- 不変条件 ----
    const r = await pg.evaluate(() => {
      const out = [];
      const de = document.documentElement;
      if (de.scrollWidth > innerWidth + 1) { const w = [...document.querySelectorAll('#view *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.tagName.toLowerCase() + '.' + [...e.classList].join('.')).slice(-3).join(' / '); out.push(`横にはみ出し（${de.scrollWidth}px > ${innerWidth}px）${w ? '：' + w : ''}`); }
      const txt = (document.querySelector('#view')?.innerText || '') + ' ' + (document.querySelector('#layer')?.innerText || '');
      for (const bad of ['NaN', 'undefined', '[object Object]', 'Infinity']) { const i = txt.indexOf(bad); if (i >= 0) out.push(`画面に「${bad}」：…${txt.slice(Math.max(0, i - 30), i + 20).replace(/\s+/g, ' ')}…`); }
      if (window.__xss) out.push('店名のHTMLが動いた（XSS）');
      if (typeof S !== 'undefined' && S.db) {
        const m = rangeOf('month'); const t = totals(m.from, m.to);
        const sum = t.byCat.reduce((a, x) => a + x.amt, 0);
        if (sum !== t.exp) out.push(`カテゴリ別の合計 ${sum} ≠ 支出 ${t.exp}`);
        if (t.exp < 0 || t.inc < 0) out.push('合計がマイナス');
        const stored = Object.keys(window.__store.txns).length;
        if (Math.abs(stored - S.txns.length) > 0) out.push(`保存先 ${stored}件 ≠ 画面 ${S.txns.length}件`);
        if (location.hash === '#home' || location.hash === '') {
          const kinds = [...document.querySelectorAll('#view .bento > *')].map((e) => [...e.classList].find((c) => c.startsWith('t-')));
          if (kinds.some((k) => !['t-balance', 't-today', 't-streak', 't-record', 't-ask'].includes(k))) out.push('ホームに決まっていない板');
        }
      }
      return out;
    }).catch((e) => [`確認できない: ${e.message.split('\n')[0]}`]);
    // 保存は少し遅れて反映されるので、件数のずれは一度待ってから確かめる
    let rr = r;
    if (r.some((x) => x.startsWith('保存先'))) { await sleep(200); rr = await pg.evaluate(() => Object.keys(window.__store.txns).length === S.txns.length ? [] : [`保存先 ${Object.keys(window.__store.txns).length}件 ≠ 画面 ${S.txns.length}件`]).then((x) => r.filter((y) => !y.startsWith('保存先')).concat(x)); }
    const newErr = errors.slice(before);
    for (const p of [...rr, ...newErr.map((m) => 'JSエラー: ' + m)]) {
      problems.push({ step: i, action: name, hash: await pg.evaluate(() => location.hash), problem: p });
    }
    if (i % 100 === 0) process.stdout.write(`${i}回（問題 ${problems.length}件）\n`);
  }
  await b.close();
  const uniq = new Map();
  for (const p of problems) { const k = p.problem.replace(/\d+/g, '#'); if (!uniq.has(k)) uniq.set(k, { ...p, times: 0 }); uniq.get(k).times++; }
  console.log(`\n${N}回のランダム操作（種=${SEED}）：${((Date.now() - t0) / 1000).toFixed(0)}秒`);
  console.log('操作の内訳:', Object.entries(counts).map(([k, v]) => `${k} ${v}`).join('、'));
  if (!uniq.size) console.log('問題なし');
  else { console.log(`問題 ${uniq.size}種類:`); for (const u of uniq.values()) console.log(`- ${u.problem}（${u.times}回。最初は${u.step}回目の ${u.action}、画面 ${u.hash}）`); }
  process.exit(uniq.size ? 1 : 0);
})();
