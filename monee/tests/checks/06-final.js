// 段階6：仕上げで見つけたこと
module.exports = ({ check, open, go, sleep, expect }) => {
  check('週の評価：比べようのない「モヤっと」について増えた・減ったと言わない', async (b) => {
    const pg = await open(b);
    await go(pg, '#insights');
    const txt = await pg.textContent('#view');
    expect(!/モヤっとしやすい出費も(増え|減っ)/.test(txt), '評価がないのに、モヤっとが増えた・減ったと言っている');
    return pg;
  });
  check('ホームのボタンやリンクは指で押せる大きさ（高さ44px以上）', async (b) => {
    const pg = await open(b);
    const small = await pg.$$eval('#view button, #view a[href]', (els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.height < 44; }).map((e) => e.textContent.trim().slice(0, 12)));
    expect(!small.length, '小さい：' + small.join('、'));
    return pg;
  });
  // ランダム操作テスト（tests/fuzz.js）で見つかったバグ
  check('金額の表示に「1,234」や文字が来ても NaN にならない', async (b) => {
    const pg = await open(b);
    const r = await pg.evaluate(() => [yen('1,234'), yen('１２００'), yen('abc'), yen(NaN), yen(undefined), yen(-500)]);
    expect(JSON.stringify(r) === JSON.stringify(['¥1,234', '¥1,200', '¥0', '¥0', '¥0', '¥500']), '表示がおかしい：' + r.join(' '));
    await go(pg, '#add-manual');
    await pg.fill('#f-amount', '1,234'); await pg.click('[data-act="additem"]'); await pg.fill('#it-0-total', '1000'); await sleep(80);
    expect(!(await pg.textContent('#view')).includes('NaN'), '手入力の照合に NaN');
    return pg;
  });
  check('長い店名でも、PC幅のふりかえりが横にはみ出さない', async (b) => {
    const pg = await open(b, { width: 1280 });
    await pg.evaluate(() => saveTxn('long', { type: 'expense', status: 'confirmed', amount: 99999, date: today(), merchant: 'あ'.repeat(80), category: 'food', items: [], note: '' }));
    await sleep(150);
    for (const u of ['week', 'month', 'year']) {
      await go(pg, '#insights'); await pg.click(`[data-act="iunit"][data-v="${u}"]`); await sleep(120);
      const w = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(w <= 1, `${u}：${w}px はみ出している`);
    }
    return pg;
  });
  check('長い店名でも、PC幅の手入力（重複の注意）が横にはみ出さない', async (b) => {
    const pg = await open(b, { width: 1280 });
    const m = 'い'.repeat(80);
    await pg.evaluate((m) => saveTxn('long2', { type: 'expense', status: 'confirmed', amount: 4321, date: today(), merchant: m, category: 'food', items: [], note: '' }), m);
    await sleep(150);
    await go(pg, '#add-manual');
    await pg.fill('#f-amount', '4321'); await pg.fill('#f-merchant', m); await sleep(150);
    const w = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(w <= 1, `${w}px はみ出している`);
    return pg;
  });
};
