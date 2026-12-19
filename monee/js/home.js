"use strict";
/* ---------- Home ----------
   ホームは「今月の状況」「記録する」「今日の問いかけ」だけ。大きさの違う白い板を組み合わせて並べる（本人の参考画像）。
   ①残り予算＋最近の支出（大）②今日（小）③連続（小）④記録する ⑤今日の問いかけ（あるときだけ）。お知らせは必要なときだけ上に1行。 */
function greet(){const h=new Date().getHours();return h<5?'こんばんは':h<11?'おはようございます':h<18?'こんにちは':'こんばんは'}
function budgetTile(){
  const st=settings();const m=rangeOf('month');const {exp}=totals(m.from,m.to);const mo=m.a.getMonth()+1;
  const recent=S.txns.filter(t=>inRange(t,m.from,m.to)&&netExpense(t)).slice(0,2);
  const rows=recent.length?`<div class="mini-list">${recent.map(t=>{const c=catBy(t.category);return `<button class="mini" data-act="detail" data-id="${esc(t.id)}">${catIcon(c)}<span class="ell">${esc(t.merchant||c.name)}</span><span class="num neg">−${yen(netExpense(t)).slice(1)}</span></button>`}).join('')}</div>`:'';
  if(!st.budget)return `<section class="tile t-balance enter" aria-labelledby="bh"><h2 class="label" id="bh">${mo}月の支出</h2><div class="big num"><span data-count="${exp}" data-key="month-exp">${yen(exp)}</span></div>
    <p class="sub" style="margin:4px 0 12px">予算を決めると、あと使える金額が出ます。</p><button class="btn ghost sm" data-act="budget">予算を決める</button>${rows}</section>`;
  const b=toInt(st.budget);const pct=b?exp/b*100:0;const over=exp>b;const warn=!over&&pct>=st.alertAt;
  const left=b-exp;const daysLeft=m.b.getDate()-new Date().getDate()+1;
  const pd=exp-Math.round(b*new Date().getDate()/m.b.getDate());
  return `<section class="tile t-balance budget ${over?'over':warn?'warn':''} enter" aria-labelledby="bh">
    <div class="between"><h2 class="label" id="bh">${over?`${mo}月は、予算をこえました`:`${mo}月、あと使えるのは`}</h2><span class="label num">${Math.round(pct)}%</span></div>
    <div class="big num"><span data-count="${Math.abs(left)}" data-key="budget-left">${yen(Math.abs(left))}</span>${over?'<span class="u">オーバー</span>':''}</div>
    <div class="barrow"><div class="bar" role="progressbar" aria-label="予算の使用率" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100,Math.round(pct))}" aria-valuetext="${Math.round(pct)}%"><i style="width:${clamp(pct,0,100)}%"></i></div><span class="sub num">/ ${yen(b)}</span></div>
    <div class="sub">${!over&&left>0&&daysLeft>0?`1日あたり <span class="num">${yen(Math.floor(left/daysLeft))}</span>・残り${daysLeft}日`:''}</div>${!over?`<div class="sub ${pd>0?'pace-warn':''}">理想のペースより${pd>0?'多め':'少なめ'}</div>`:''}
    ${optCall('heroLine').join('')}
    ${rows}
  </section>`;
}
function todayTile(){
  const t0=today();const td=S.txns.filter(t=>t.date===t0&&netExpense(t));const sum=td.reduce((a,t)=>a+netExpense(t),0);const st=dayState(t0);
  return `<a class="tile t-today enter" href="#history" aria-label="今日の支出 ${yen(sum)}、${td.length}件"><span class="label">今日</span><span class="mid-num num">${yen(sum)}</span><span class="sub">${st==='zero'?'0円の日':`${td.length}件の支出`}</span></a>`;
}
function streakTile(){
  const s=recordStats();
  return `<button class="tile t-streak enter" data-act="footprint" aria-label="${s.streak}日続けて記録中。記録の足あとを見る"><span class="label">連続</span><span class="mid-num num">${s.streak}<span class="u">日</span></span><span class="sub">記録の足あと</span></button>`;
}
function quickTile(){
  const fv=favorites();
  return `<section class="tile t-record quick enter" aria-labelledby="qh"><h2 class="label" id="qh">記録する</h2>
  <div class="grid2"><button class="btn primary" data-act="quick">${ic('plus','sm')}金額を入れる</button><button class="btn ghost" data-act="gaman">${ic('piggy','sm')}がまんした</button></div>
  <a class="link" href="#add-chat">${ic('chat','sm')}話して記録する</a>
  ${fv.length?`<div><div class="label" style="margin-bottom:8px">いつもの</div><div class="favs">${fv.map(favBtn).join('')}</div></div>`:''}</section>`;
}
function todayQuestion(){ // 問いかけは1つだけ。①昨日の記録 ②夕方以降の今日の記録 ③数日前の「買ってよかった？」
  const t0=today(),y=ymd(new Date(Date.now()-864e5)),first=firstRecordDate();
  const askDay=(ds,label)=>`<section class="tile t-ask ask enter" aria-labelledby="ah"><h2 class="label" id="ah">今日の問いかけ</h2><div class="q">${label}は、何か買いましたか？</div><div class="sub">まだ記録がありません。使っていなければ「0円でした」を押してください。</div><div class="grid2" style="margin-top:12px"><button class="btn ghost" data-act="zeroday" data-d="${ds}">0円でした</button><button class="btn ghost" data-act="quickday" data-d="${ds}">記録する</button></div></section>`;
  if(first&&first<=y&&dayState(y)==='none')return askDay(y,'昨日');
  if(new Date().getHours()>=17&&dayState(t0)==='none')return askDay(t0,'今日');
  const t=unratedRecent()[0];if(!t)return '';
  const ago=Math.round((parseD(t0)-parseD(t.date))/864e5);
  return `<section class="tile t-ask ask enter" aria-labelledby="ah"><h2 class="label" id="ah">今日の問いかけ</h2>
   <div class="between" style="align-items:flex-start"><div style="min-width:0"><div class="q">${ago}日前の「${esc(t.merchant||catBy(t.category).name)}」、買ってよかったですか？</div><div class="sub">${fmtDay(t.date)}　${esc(catBy(t.category).name)}</div></div><span class="num neg" style="flex:none">−${yen(netExpense(t)).slice(1)}</span></div>
   <div class="feels">${feelButtons(t)}</div></section>`;
}
function homeView(){
  const st=settings();const d=new Date();
  const head=`<div class="topbar"><span class="logo">monee.</span></div><div class="greet"><div class="label">${d.getMonth()+1}月${d.getDate()}日（${WD[d.getDay()]}）</div><h1 class="h">${greet()}${st.name?`、${esc(st.name)}さん`:''}</h1></div>`;
  if(!ready()&&!S.txns.length)return head+slowNote()+skeleton();
  return head+slowNote()+notesStrip()+`<div class="bento">${budgetTile()}${todayTile()}${streakTile()}${quickTile()}${todayQuestion()}</div>`;
}
