// ホーム：今月の状況・記録する・今日の問いかけだけ。お知らせは必要なときだけ1行。キャラクターは出さない。
module.exports = ({ check, open, go, sleep, count, expect }) => {
  check('ホームは決まった板だけ（残り予算・今日・連続・記録する・問いかけ）', async (b) => {
    const pg = await open(b);
    const kinds = await pg.$$eval('#view .bento > *', (els) => els.map((e) => [...e.classList].find((c) => c.startsWith('t-'))));
    const allowed = ['t-balance', 't-today', 't-streak', 't-record', 't-ask'];
    expect(kinds.every((k) => allowed.includes(k)), `決まっていない板がある：${kinds.join(',')}`);
    expect(kinds.length <= 5, `板が${kinds.length}枚ある`);
    const txt = await pg.textContent('#view');
    for (const gone of ['ドット', 'がまん貯金', '最近の記録', '今月の内訳']) expect(!txt.includes(gone), `ホームに「${gone}」が残っている`);
    return pg;
  });
  check('お知らせの1行：定期の支払いを記録できる', async (b) => {
    const pg = await open(b);
    await pg.evaluate(() => saveSettings({ recurring: [{ id: 'r1', name: 'スマホ代', amount: 2980, day: 1, category: 'phone', method: '' }] }));
    await sleep(150);
    await pg.click('#view .note-strip [data-act="recur"]'); await sleep(150);
    expect(await pg.evaluate(() => location.hash) === '#add-manual', '記録画面に移らない');
    expect(await pg.inputValue('#f-amount') === '2980', '金額が入っていない');
    return pg;
  });
  check('ふりかえりにお知らせとがまん貯金がある', async (b) => {
    const pg = await open(b);
    await go(pg, '#insights');
    const txt = await pg.textContent('#view');
    expect(txt.includes('がまん貯金'), 'がまん貯金がない');
    expect(txt.includes('予算の'), 'お知らせ（カテゴリ予算）がない');
    return pg;
  });
};
