// 続く仕組み（連続記録・記録の足あと、話して記録）
module.exports = ({ check, open, go, sleep, count, expect }) => {
  check('連続記録の数え方と「記録の足あと」', async (b) => {
    const pg = await open(b);
    const st = await pg.evaluate(() => recordStats());
    expect(st.streak >= 4, `連続記録が少なすぎる（${st.streak}）`); // 今日〜5日前まで記録あり（モック）
    expect((await pg.textContent('#view .t-streak')).includes(String(st.streak)), 'ホームの「連続」に日数が出ない');
    await pg.click('#view .t-streak'); await sleep(100);
    const txt = await pg.textContent('#layer');
    expect(txt.includes('記録の足あと') && txt.includes('はじめての記録'), '足あとシートの中身');
    return pg;
  });
  check('足あとは実際の記録だけから作る', async (b) => {
    const pg = await open(b, { empty: true });
    expect((await pg.evaluate(() => recordMemories())).length === 0, '記録がないのに足あとがある');
    return pg;
  });
  check('話して記録：0円の日とがまんを確認カードから記録', async (b) => {
    const pg = await open(b);
    await pg.evaluate(() => { S.sample = async () => ({ text: '' }); });
    await go(pg, '#add-chat');
    await pg.evaluate(() => { const T = chatTools(); const y = ymd(new Date(Date.now() - 6 * 864e5)); T.find((t) => t.name === 'propose_no_spend_day').execute({ date: y }); T.find((t) => t.name === 'propose_gaman').execute({ name: 'スタバ', amount: 680 }); });
    await sleep(100);
    expect(await count(pg, 'days') === 0 && await count(pg, 'skips') === 0, 'カードを押す前に保存された');
    await pg.click('[data-act="psave"] >> nth=0'); await sleep(150);
    await pg.click('[data-act="psave"] >> nth=0'); await sleep(150);
    expect(await count(pg, 'days') === 1, '0円の日が記録されない');
    expect(await count(pg, 'skips', "x.status==='pending'&&x.amount===680") === 1, 'がまんが記録されない');
    return pg;
  });
  check('支出のある日は0円の日にしない（チャット）', async (b) => {
    const pg = await open(b);
    const r = await pg.evaluate(() => chatTools().find((t) => t.name === 'propose_no_spend_day').execute({ date: today() }));
    expect(r.shown === false, '支出がある日なのに0円カードを出した');
    return pg;
  });
};
