"use strict";
/* お知らせと記録の足あと（キャラクターなし）。
   homeNotes()：ホームの上に出す短いお知らせ。やることがあるときと、気をつけたいときだけ。先頭ほど大事。
   recordStats()：記録した日・連続日数。recordMemories()：実際の記録から作る足あと（作り話はしない）。 */
function recordedDates(){const s=new Set();for(const t of S.txns)if(t.status!=='draft'&&t.date)s.add(t.date);for(const [d,v] of Object.entries(S.days))if(v?.zero)s.add(d);return s}
function recordStats(){
  const set=recordedDates();const t0=today();const days=[...set].filter(d=>d<=t0).sort();
  let streak=0;const d=parseD(t0);if(!set.has(t0))d.setDate(d.getDate()-1);while(set.has(ymd(d))){streak++;d.setDate(d.getDate()-1)}
  let best=0,run=0,prev=null;for(const x of days){run=prev&&Math.round((parseD(x)-parseD(prev))/864e5)===1?run+1:1;best=Math.max(best,run);prev=x}
  return {n:days.length,streak,best,first:days[0]||null};
}
function recordMemories(){
  const out=[];const st=recordStats();if(!st.first)return out;
  out.push(`はじめての記録：${fmtDay(st.first)}`);
  if(st.best>=2)out.push(`いちばん長い連続：${st.best}日`);
  const zc=Object.values(S.days).filter(v=>v?.zero).length;if(zc)out.push(`「0円でした」の日：${zc}日`);
  const gm=skipTotals('','');if(gm.moved)out.push(`がまんして貯金に移した合計：${yen(gm.moved)}`);
  const fav={},bad={};for(const t of S.txns){if(!t.merchant)continue;if(t.feel==='good')fav[t.merchant]=(fav[t.merchant]||0)+1;if(t.feel==='bad')bad[t.merchant]=(bad[t.merchant]||0)+1}
  const g=Object.entries(fav).sort((a,b)=>b[1]-a[1])[0];if(g&&g[1]>=2)out.push(`「よかった」が多い店：${g[0]}（${g[1]}回）`);
  const b=Object.entries(bad).sort((a,b)=>b[1]-a[1])[0];if(b&&b[1]>=2)out.push(`「モヤっと」が多い店：${b[0]}（${b[1]}回）`);
  const w=rangeOf('week',-1);const sk={};S.skips.filter(x=>inRange(x,w.from,w.to)).forEach(x=>sk[x.name]=(sk[x.name]||0)+1);const s1=Object.entries(sk).sort((a,b)=>b[1]-a[1])[0];if(s1)out.push(`先週いちばんがまんしたもの：${s1[0]}（${s1[1]}回）`);
  return out;
}
/* tone：todo（やること）／warn（気をつけたい）／info（そのほか） */
function homeNotes(){
  const st=settings();const out=[];const m=rangeOf('month');const {exp}=totals(m.from,m.to);
  const b=toInt(st.budget);const dl=m.b.getDate()-new Date().getDate()+1;
  const pend=pendingInbox();if(pend.length)out.push({tone:'todo',text:`メールなどから届いた支出の候補が${pend.length}件あります。`,btn:['確認する','data-go="add"']});
  const dr=S.txns.filter(t=>t.status==='draft').length;if(dr)out.push({tone:'todo',text:`下書きが${dr}件あります。確定するまで集計に入りません。`,btn:['見る','data-act="drafts"']});
  const dn=new Date().getDate();const miss=st.recurring.find(r=>toInt(r.day)<=dn&&!S.txns.some(t=>t.recurringId===r.id&&inRange(t,m.from,m.to)));
  if(miss)out.push({tone:'todo',text:`毎月${toInt(miss.day)}日の「${miss.name}」（${yen(miss.amount)}）が、今月まだ記録されていません。`,btn:['記録する',`data-act="recur" data-id="${esc(miss.id)}"`]});
  out.push(...optCall('notes').flat());
  if(b&&exp>b)out.push({tone:'warn',text:`予算を${yen(exp-b)}こえています。`});
  else if(b&&exp/b*100>=st.alertAt)out.push({tone:'warn',text:`予算の${Math.round(exp/b*100)}%を使いました。残り${dl}日、1日${yen(Math.floor((b-exp)/dl))}までです。`});
  const over=catBudgets(m.from,m.to).find(x=>x.used>x.bud);if(over)out.push({tone:'warn',text:`「${over.c.name}」が予算を${yen(over.used-over.bud)}こえています。`});
  const gp=skipTotals('','');if(gp.nPending)out.push({tone:'info',text:`まだ貯金に移していないがまんが${yen(gp.pending)}あります。`,btn:['移した','data-act="gmove"']});
  return out;
}
function notesStrip(){
  const L=homeNotes();if(!L.length)return '';const x=L[0];
  return `<div class="note-strip ${x.tone} enter" role="status"><span class="note-mark" aria-hidden="true"></span><p>${esc(x.text)}</p>${x.btn?`<button class="btn ghost sm" ${x.btn[1]}>${esc(x.btn[0])}</button>`:''}${L.length>1?`<a class="note-more" href="#insights">ほか${L.length-1}件</a>`:''}</div>`;
}
function footprintSheet(){
  const st=recordStats();const mem=recordMemories();
  openSheet(`${sheetHead('記録の足あと')}
   <div class="stat3"><div><div class="label">記録した日</div><div class="v num">${st.n}<span class="u">日</span></div></div><div><div class="label">いまの連続</div><div class="v num">${st.streak}<span class="u">日</span></div></div><div><div class="label">最長の連続</div><div class="v num">${st.best}<span class="u">日</span></div></div></div>
   <p class="sub" style="margin:10px 0 0">支出・収入を記録した日と「0円でした」の日を数えています。</p>
   ${mem.length?`<ul class="facts">${mem.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'<p class="sub">記録が増えると、ここに足あとがたまっていきます。</p>'}`,{label:'記録の足あと'});
}
