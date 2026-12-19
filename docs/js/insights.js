"use strict";
/* ---------- ムダの判定・週の集計 ---------- */
// 設定の「除くメモの言葉」を含む記録（家族のお金など）
const isFam=t=>settings().excludeWords.some(w=>w&&(t.note||'').includes(w));
// 何がムダかは決め打ちせず、本人の「モヤっと」評価から学ぶ
function moyattoModel(){
  const by={},cat={};
  for(const t of S.txns){if(t.type!=='expense'||!FEEL[t.feel])continue;const bad=t.feel==='bad';const k=norm(t.merchant);
    if(k){const o=by[k]=by[k]||{bad:0,ok:0};bad?o.bad++:o.ok++}
    const c=cat[t.category]=cat[t.category]||{bad:0,ok:0};bad?c.bad++:c.ok++}
  return {by,cat,rated:Object.keys(cat).length>0};
}
function wasteType(t,M){
  if(t.recurringId||!netExpense(t))return null;
  if(t.feel==='bad')return catBy(t.category).name;
  if(t.feel)return null;
  const o=M.by[norm(t.merchant)];if(o&&o.bad>=2&&o.bad>o.ok)return catBy(t.category).name;
  const c=M.cat[t.category];if(c&&c.bad>=3&&c.bad>c.ok)return catBy(t.category).name;
  return null;
}
function weekStat(from,to,exFam,M){
  let exp=0,waste=0,wn=0,days=new Set();const byType={},items=[];
  for(const t of S.txns){if(!inRange(t,from,to))continue;if(exFam&&isFam(t))continue;const e=netExpense(t);if(!e)continue;exp+=e;days.add(t.date);const w=wasteType(t,M);if(w){waste+=e;wn++;byType[w]=byType[w]||{n:0,amt:0};byType[w].n++;byType[w].amt+=e;items.push({t,e,w})}}
  return {exp,waste,wn,byType,items:items.sort((a,b)=>b.e-a.e),days:days.size};
}

/* ---------- カレンダー ---------- */
function calendarSection(r){
  const ws=settings().weekStart;const t0=today();
  const vals={};S.txns.forEach(t=>{if(inRange(t,r.from,r.to)){const e=netExpense(t);if(e)vals[t.date]=(vals[t.date]||0)+e}});
  const max=Math.max(1,...Object.values(vals));
  const lead=(r.a.getDay()-ws+7)%7;const dim=r.b.getDate();
  const short=v=>v>=100000?Math.round(v/10000)+'万':v.toLocaleString('ja-JP');
  let cells=[...Array(7)].map((_,i)=>`<div class="wd" aria-hidden="true">${WD[(i+ws)%7]}</div>`).join('')+'<div aria-hidden="true"></div>'.repeat(lead);
  for(let d=1;d<=dim;d++){const ds=`${r.a.getFullYear()}-${pad(r.a.getMonth()+1)}-${pad(d)}`;const v=vals[ds]||0;const fut=ds>t0;const q=v/max;const lv=v?(q<=.25?1:q<=.5?2:q<=.75?3:4):0;const st=fut?'fut':dayState(ds);
    const lab=v?yen(v):st==='zero'?'0円でした':st==='none'?'記録なし':'';const show=v?short(v):st==='zero'?'0':st==='none'?'—':'&nbsp;';
    cells+=`<button type="button" class="${lv?'l'+lv:''}${st==='zero'?' zero':''}${st==='none'?' none':''}${fut?' fut':''}${ds===t0?' today':''}" data-act="iday" data-d="${ds}" aria-pressed="${S.ins.day===ds}" aria-label="${fmtDay(ds)} ${lab}"><span class="dn">${d}</span><span class="da">${show}</span></button>`}
  const sel=S.ins.day&&S.ins.day>=r.from&&S.ins.day<=r.to?S.ins.day:null;
  const dayList=sel?S.txns.filter(t=>t.date===sel):[];const dayTot=dayList.reduce((a,t)=>a+netExpense(t),0);
  return `<section class="section"><div class="sec-h"><h2 class="s">カレンダー</h2><span class="sub">日付をタップで記録を表示</span></div><div class="card"><div class="cal">${cells}</div>
   <div class="cal-leg"><span>少</span><i style="background:var(--heat1)"></i><i style="background:var(--heat2)"></i><i style="background:var(--heat3)"></i><i style="background:var(--heat4)"></i><span>多</span><span style="margin-left:10px;color:var(--primary);font-weight:700">0</span><span>= 0円でした</span><span style="margin-left:8px">—</span><span>= 記録なし</span></div>
   ${sel?`<div style="margin-top:14px;border-top:1px solid var(--border);padding-top:10px"><div class="between" style="margin-bottom:2px"><b>${fmtDay(sel)}</b><span class="num sub">${dayTot?'支出 '+yen(dayTot):''}</span></div>${(()=>{const st=dayState(sel);const fut=sel>today();
     if(st==='zero')return `<p class="sub" style="margin:6px 0 10px">${ic('check','sm')} 0円の日として記録しています。</p><div class="grid2"><button class="btn ghost sm" data-act="unzeroday" data-d="${sel}">取り消す</button><button class="btn soft sm" data-act="quickday" data-d="${sel}">${ic('plus','sm')}記録を追加</button></div>`;
     const list=dayList.length?dayList.map(txRow).join(''):`<p class="sub" style="margin:6px 0 10px">${fut?'まだ先の日です。':'この日の記録はありません。'}</p>`;
     return list+(st==='none'&&!fut?`<div class="grid2" style="margin-top:8px"><button class="btn soft sm" data-act="zeroday" data-d="${sel}">${ic('check','sm')}0円でした</button><button class="btn ghost sm" data-act="quickday" data-d="${sel}">${ic('plus','sm')}記録を追加</button></div>`:`<button class="btn soft sm" style="margin-top:8px" data-act="quickday" data-d="${sel}">${ic('plus','sm')}この日の記録を追加</button>`)})()}</div>`:''}
  </div></section>`;
}

/* ---------- お知らせ（ふりかえりの先頭に出す） ---------- */
function notices(){
  const st=settings();const out=[];const m=rangeOf('month');const {exp}=totals(m.from,m.to);
  const pend=S.inbox.filter(x=>x.status==='pending'||(x.status==='snoozed'&&(x.snoozeUntil||'')<=today()));
  if(pend.length)out.push(`<button class="notice info" style="width:100%;text-align:left;border:1px solid var(--info-border)" data-go="add">${ic('mail')}<div style="flex:1"><b>確認待ちの候補が${pend.length}件</b><div class="sub">メールなどから見つかった支出です。確認してから保存されます。</div></div>${ic('right','sm')}</button>`);
  if(st.budget&&exp>toInt(st.budget))out.push(`<div class="notice danger">${ic('alert')}<div><b>予算を${yen(exp-toInt(st.budget))}超えています</b><div class="sub">残りの日は大きな出費を控えめに。</div></div></div>`);
  else if(st.budget&&exp/toInt(st.budget)*100>=st.alertAt)out.push(`<div class="notice warn">${ic('alert')}<div><b>予算の${Math.round(exp/toInt(st.budget)*100)}%を使いました</b><div class="sub">残りは ${yen(toInt(st.budget)-exp)} です。</div></div></div>`);
  for(const x of catBudgets(m.from,m.to).slice(0,3)){if(x.used>x.bud)out.push(`<div class="notice danger">${ic('alert')}<div><b>${esc(x.c.name)}が予算を${yen(x.used-x.bud)}超えました</b><div class="sub num">${yen(x.used)} ／ 予算 ${yen(x.bud)}</div></div></div>`);else if(x.pct>=st.alertAt)out.push(`<div class="notice warn">${ic('alert')}<div><b>${esc(x.c.name)}が予算の${Math.round(x.pct)}%に達しました</b><div class="sub num">残り ${yen(x.bud-x.used)}</div></div></div>`)}
  const drafts=S.txns.filter(t=>t.status==='draft');
  if(drafts.length)out.push(`<button class="notice warn" style="width:100%;text-align:left" data-act="drafts">${ic('pencil')}<div style="flex:1"><b>下書きが${drafts.length}件あります</b><div class="sub">確定するまで集計には入りません。</div></div>${ic('right','sm')}</button>`);
  const d=new Date().getDate();
  for(const r of st.recurring){if(toInt(r.day)>d)continue;const has=S.txns.some(t=>t.recurringId===r.id&&inRange(t,m.from,m.to));if(!has)out.push(`<div class="notice plain">${ic('repeat')}<div style="flex:1"><b>${esc(r.name)}（${yen(r.amount)}）</b><div class="sub">毎月${toInt(r.day)}日の定期支払いが今月まだ記録されていません。</div></div><button class="btn soft sm" data-act="recur" data-id="${esc(r.id)}">記録</button></div>`)}
  // simple observation from real data
  const p=rangeOf('month',-1);const cur=totals(m.from,m.to).byCat,prev=totals(p.from,p.to).byCat;
  const dayN=new Date().getDate(),dim=m.b.getDate();
  for(const x of cur){const pv=prev.find(y=>y.cat===x.cat);if(pv&&x.amt>pv.amt&&x.amt>=3000){out.push(`<div class="notice plain">${ic('sparkles')}<div><b>${esc(x.c.name)}が先月の合計を上回りました</b><div class="sub num">今月 ${yen(x.amt)} ／ 先月 ${yen(pv.amt)}（${dayN}日目時点）</div></div></div>`);break}}
  return out;
}

/* ---------- ふりかえり ----------
   上から：①支出の合計と比べ（月は予算も）②グラフ1つ ③カテゴリ別 ④気づき（短い一覧）⑤大きな出費 ⑥使う人だけの物。
   週の点数・8週のグラフ・同じ数字のカードの重複はやめた。 */
function trendChart(I,r){
  let buckets=[];
  if(I.unit==='year'){for(let m=0;m<12;m++){const a=new Date(r.a.getFullYear(),m,1),b=new Date(r.a.getFullYear(),m+1,0);buckets.push({label:`${m+1}`,full:`${m+1}月`,from:ymd(a),to:ymd(b)})}}
  else{const d=new Date(r.a);while(ymd(d)<=r.to){const s=ymd(d);buckets.push({label:WD[d.getDay()],full:fmtDay(s),from:s,to:s});d.setDate(d.getDate()+1)}}
  buckets.forEach(b=>b.v=S.txns.filter(t=>inRange(t,b.from,b.to)).reduce((a,t)=>a+netExpense(t),0));
  const max=Math.max(1,...buckets.map(b=>b.v));const W=640,H=220,pl=4,pb=32,n=buckets.length,bw=(W-pl*2)/n;const t0=today();
  const sel=I.sel!=null&&buckets[I.sel]?buckets[I.sel]:null;
  const svg=`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="支出の推移グラフ"><line x1="0" x2="${W}" y1="${H-pb}" y2="${H-pb}" stroke="var(--border)"/>${buckets.map((b,i)=>{const h=b.v/max*(H-pb-14);const x=pl+i*bw;const curB=t0>=b.from&&t0<=b.to;return `<rect class="b ${curB?'cur':''} ${I.sel===i?'sel':''}" x="${x+bw*.2}" y="${H-pb-h}" width="${bw*.6}" height="${Math.max(h,b.v?2:0)}" rx="${Math.min(5,bw*.3)}"/><text x="${x+bw/2}" y="${H-8}" text-anchor="middle">${b.label}</text><rect class="hit" x="${x}" y="0" width="${bw}" height="${H}" data-act="isel" data-i="${i}"><title>${b.full} ${yen(b.v)}</title></rect>`}).join('')}</svg>`;
  return `<section class="section"><div class="sec-h"><h2 class="s">${I.unit==='year'?'月ごと':'日ごと'}</h2><span class="sub num" aria-live="polite">${sel?`${esc(sel.full)}　${yen(sel.v)}`:'棒を押すと金額'}</span></div>${svg}<table class="sr-only"><caption>支出の推移</caption>${buckets.map(b=>`<tr><th>${b.full}</th><td>${yen(b.v)}</td></tr>`).join('')}</table></section>`;
}
function summaryTile(I,r,pv,cur,prev){
  const diff=cur.exp-prev.exp,pct=prev.exp?Math.round(diff/prev.exp*100):null;
  const unitL={week:'先週',month:'先月',year:'昨年'}[I.unit]+(pv.partial?'の同じ日まで':'');
  const st=settings();const b=I.unit==='month'?toInt(st.budget):0;
  const isCur=I.offset===0;const dn=new Date().getDate(),dim=r.b.getDate();const proj=b&&isCur?Math.round(cur.exp/dn*dim):null;
  return `<section class="tile sum-tile enter"><div class="between"><span class="label">支出</span><span class="label">収入 <span class="num">${yen(cur.inc)}</span></span></div>
   <div class="big num">${yen(cur.exp)}</div>
   <div class="sub ${diff>0&&prev.exp?'pace-warn':''}">${prev.exp?`${unitL}より ${diff>=0?'+':'−'}${yen(diff).slice(1)}${pct!=null?`（${pct>0?'+':''}${pct}%）`:''}`:`${unitL}の記録はありません`}</div>
   ${b?`<div class="barrow" style="margin-top:12px"><div class="bar prog"><i style="width:${clamp(cur.exp/b*100,0,100)}%;${cur.exp>b?'background:var(--neg)':''}"></i></div><span class="sub num">/ ${yen(b)}</span></div>${proj!=null?`<div class="sub">このペースだと月末に約 <span class="num">${yen(proj)}</span></div>`:''}`:''}
  </section>`;
}
function factsList(I,r,cur){
  const rows=[];const row=(label,val,extra='',act='')=>`<${act?'button':'div'} class="fact" ${act}><span>${label}</span><span class="num">${val}</span>${extra}</${act?'button':'div'}>`;
  const end=r.to>today()?today():r.to;const dc=dayCounts(r.from,end);
  rows.push(row('1日平均',yen(cur.exp/Math.max(1,dc.days))));
  rows.push(row('0円の日',`${dc.zero}日`,dc.none?`<span class="sub">記録なし ${dc.none}日</span>`:''));
  const ft=feelTotals(r.from,r.to);const rated=ft.good+ft.meh+ft.bad;
  rows.push(row('モヤっと出費',rated?`${yen(ft.bad)}`:'—',rated?`<span class="sub">${ft.n.bad}件</span>`:`<span class="sub">評価すると出ます</span>`));
  if(I.unit==='week'){const M=moyattoModel();const ex=!!I.exFam;const ws=weekStat(r.from,r.to,ex,M);if(M.rated)rows.push(row('モヤっとしやすい出費',yen(ws.waste),`<span class="sub">${ws.wn}回</span>`))}
  const sk=skipTotals(r.from,r.to);rows.push(row('がまん貯金',yen(sk.amt),sk.n?`<span class="sub">移した ${yen(sk.moved)}</span>`:'',sk.n||skipTotals('','').n?'data-act="gamanlist"':''));
  const famN=I.unit==='week'?S.txns.filter(t=>inRange(t,r.from,r.to)&&isFam(t)&&netExpense(t)).length:0;
  return `<section class="section"><div class="sec-h"><h2 class="s">気づき</h2></div><div class="facts-list">${rows.join('')}</div>
   ${famN?`<label class="check" style="margin-top:6px"><input type="checkbox" data-act="ifam" ${I.exFam?'checked':''}> 「${esc(settings().excludeWords.join('・'))}」とメモした支出（${famN}件）を除く</label>`:''}</section>`;
}
function insightsView(){
  const I=S.ins;const r=rangeOf(I.unit,I.offset);const pv=prevSameElapsed(I.unit,I.offset);
  const head=`<div class="topbar"><span class="logo">monee.</span></div><h1 class="h" style="margin-bottom:16px">ふりかえり</h1>
  <div class="seg" role="group" aria-label="期間の単位" style="margin-bottom:8px">${[['week','週'],['month','月'],['year','年']].map(([k,l])=>`<button aria-pressed="${I.unit===k}" data-act="iunit" data-v="${k}">${l}</button>`).join('')}</div>
  <div class="between" style="margin-bottom:12px"><button class="iconbtn" data-act="ioff" data-v="-1" aria-label="前の期間">${ic('left')}</button><b class="num">${esc(r.label)}</b><button class="iconbtn" data-act="ioff" data-v="1" aria-label="次の期間" ${I.offset>=0?'disabled style="opacity:.3"':''}>${ic('right')}</button></div>`;
  if(!ready()&&!S.txns.length)return head+skeleton();
  if(!S.txns.length)return head+`<div class="card">${emptyState('chart','まだ記録がありません','記録すると、ここに合計や内訳が出ます。')}</div>`;
  const cur=totals(r.from,r.to),prev=totals(pv.from,pv.to);const st=settings();
  const ns=I.offset===0&&I.unit!=='year'?notices():[];
  const big=I.unit!=='week'?S.txns.filter(t=>inRange(t,r.from,r.to)&&netExpense(t)).sort((a,b)=>netExpense(b)-netExpense(a)).slice(0,3):[];
  const cbs=I.unit==='month'?catBudgets(r.from,r.to):[];
  const im={};S.txns.filter(t=>inRange(t,r.from,r.to)&&netExpense(t)).forEach(t=>(t.items||[]).forEach(i=>{const k=String(i.name||'').trim();if(!k)return;im[k]=im[k]||{n:0,amt:0,name:k};im[k].n+=toInt(i.qty)||1;im[k].amt+=toInt(i.total)}));
  const topItems=Object.values(im).sort((a,b)=>b.amt-a.amt).slice(0,5);
  const goals=st.goals;
  return head
   +(ns.length?`<section style="margin-bottom:16px"><h2 class="sr-only">お知らせ</h2><div class="stack" style="gap:8px">${ns.join('')}</div></section>`:'')
   +`<div class="cols"><div>${summaryTile(I,r,pv,cur,prev)}
   ${I.unit==='month'?calendarSection(r):trendChart(I,r)}
   <section class="section"><div class="sec-h"><h2 class="s">カテゴリ別</h2></div>${breakdown(cur.byCat,cur.exp,false)}
    ${cbs.length?`<div class="stack" style="margin-top:14px">${cbs.map(x=>`<div><div class="between sub"><span>${esc(x.c.name)}の予算</span><span class="num" style="${x.used>x.bud?'color:var(--neg)':''}">${yen(x.used)} / ${yen(x.bud)}</span></div><div class="prog" style="margin-top:6px"><i style="width:${clamp(x.pct,0,100)}%;${x.pct>100?'background:var(--neg)':''}"></i></div></div>`).join('')}</div>`:''}</section>
   </div><div>
   ${factsList(I,r,cur)}
   ${big.length?`<section class="section"><div class="sec-h"><h2 class="s">大きな出費</h2></div>${big.map(txRow).join('')}</section>`:''}
   ${I.offset===0?optionSections():''}
   ${goals.length?`<section class="section"><div class="sec-h"><h2 class="s">貯金の目標</h2><a class="link" href="#settings">編集</a></div><div class="stack">${goals.map(g=>{const p=toInt(g.target)?toInt(g.saved)/toInt(g.target)*100:0;return `<div><div class="between"><span class="ell">${esc(g.name)}</span><span class="num sub">${yen(g.saved)} / ${yen(g.target)}</span></div><div class="prog" style="margin-top:6px" role="progressbar" aria-label="${esc(g.name)}の達成率" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(clamp(p,0,100))}"><i style="width:${clamp(p,0,100)}%"></i></div></div>`}).join('')}</div></section>`:''}
   ${topItems.length?`<section class="section"><div class="sec-h"><h2 class="s">よく買っているもの</h2></div>${topItems.map(x=>`<div class="fact"><span class="ell">${esc(x.name)}</span><span class="num">${yen(x.amt)}</span><span class="sub">${x.n}点</span></div>`).join('')}</section>`:''}
   ${S.sample&&cur.exp?`<section class="section"><div class="sec-h"><h2 class="s">AIのまとめ</h2></div>${S.ins.ai?`<div style="white-space:pre-wrap;font-size:15px">${esc(S.ins.ai)}</div>`:''}<button class="btn ghost sm" style="margin-top:8px" data-act="iai" ${S.ins.aiBusy?'disabled':''}>${S.ins.aiBusy?ic('loader','sm spin')+'まとめています…':S.ins.ai?'もう一度':'この期間をまとめる'}</button></section>`:''}
   </div></div>`;
}

async function runInsightAI(){
  const I=S.ins;const r=rangeOf(I.unit,I.offset),pv=prevSameElapsed(I.unit,I.offset);const cur=totals(r.from,r.to),prev=totals(pv.from,pv.to);const st=settings();
  const data={period:r.label,expense:cur.exp,income:cur.inc,previous_expense:prev.exp,by_category:cur.byCat.map(x=>({name:x.c.name,amount:x.amt,previous:prev.byCat.find(y=>y.cat===x.cat)?.amt||0})),budget:I.unit==='month'?toInt(st.budget)||null:null};
  I.aiBusy=true;render();
  try{const res=await S.sample(`次の家計簿の集計データから、気づきを3つ、日本語で短い箇条書き（「・」始まり）で書いてください。数値はデータにあるものだけを使い、計算や推測で新しい数字を作らないこと。説教口調は避け、具体的で前向きな提案を1つ含めてください。\n${JSON.stringify(data)}`,{modelTier:'quick',cache:false});I.ai=res.text.trim()}
  catch(e){toast(e?.code==='rate_limited'?'混み合っています。少し待ってからお試しください':'分析できませんでした',{err:true})}
  I.aiBusy=false;render();
}

